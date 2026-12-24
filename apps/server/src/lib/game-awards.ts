import { BoundedTtlCache } from "./bounded-ttl-cache";
import { type IgdbPost, igdbWithRetry } from "./game-detail-extras";
import { cachedRead, cacheRedis } from "./redis-cache";
import { fetchWikidataJson } from "./wikidata-sparql";

/** Awards from Wikidata, matched by Steam app id or IGDB slug. */

const AWARDS_TTL_SEC = 24 * 60 * 60;
const WIKIDATA_TIMEOUT_MS = 12_000;
/** Generic agent: no patron data leaves the server. */
const WIKIDATA_USER_AGENT = "Sense/1.0 (game detail awards)";

export type GameAwardEntry = {
	/** "The Game Awards", "Golden Joystick Awards"… */
	ceremony: string;
	/** "Game of the Year" — null when Wikidata only names the award. */
	category: string | null;
	status: "won" | "nominated";
	year: number | null;
};

/**
 * Wikidata award labels name the ceremony and category together:
 * "The Game Awards − Game of the Year", "Steam Award for Best Environment".
 */
export function splitAwardLabel(label: string): {
	ceremony: string;
	category: string | null;
} {
	const trimmed = label.trim();
	const dashed = trimmed.split(/\s+[-−–—]\s+/);
	if (dashed.length >= 2) {
		return {
			ceremony: (dashed[0] ?? trimmed).trim(),
			category: dashed.slice(1).join(" – ").trim() || null,
		};
	}
	const forMatch = trimmed.match(/^(.*?\bAwards?)\s+for\s+(.+)$/i);
	if (forMatch) {
		const ceremony = (forMatch[1] ?? "").trim();
		return {
			ceremony: /awards$/i.test(ceremony) ? ceremony : `${ceremony}s`,
			category: (forMatch[2] ?? "").trim() || null,
		};
	}
	return { ceremony: trimmed, category: null };
}

export function parseWikidataGameAwards(json: unknown): GameAwardEntry[] {
	const bindings =
		(
			json as {
				results?: {
					bindings?: {
						awardLabel?: { value?: string };
						status?: { value?: string };
						year?: { value?: string };
					}[];
				};
			} | null
		)?.results?.bindings ?? [];
	const byKey = new Map<string, GameAwardEntry>();
	for (const binding of bindings) {
		const label = binding.awardLabel?.value?.trim();
		const status = binding.status?.value;
		// Unlabelled items come back as their Q-id — skip those.
		if (!label || /^Q\d+$/.test(label)) continue;
		if (status !== "won" && status !== "nominated") continue;
		const yearMatch = binding.year?.value?.match(/\b(19|20)\d{2}\b/)?.[0];
		const year = yearMatch ? Number(yearMatch) : null;
		const { ceremony, category } = splitAwardLabel(label);
		const key = `${label.toLowerCase()}|${year ?? ""}`;
		const existing = byKey.get(key);
		// A win beats a nomination for the same award and year.
		if (existing && !(status === "won" && existing.status === "nominated")) {
			continue;
		}
		byKey.set(key, { ceremony, category, status, year });
	}
	return [...byKey.values()].sort(
		(a, b) =>
			(a.status === "won" ? 0 : 1) - (b.status === "won" ? 0 : 1) ||
			(b.year ?? 0) - (a.year ?? 0),
	);
}

function wikidataAwardsQuery(input: {
	steamAppId: number | null;
	igdbSlug: string | null;
}): string | null {
	const matches: string[] = [];
	if (input.steamAppId != null) {
		matches.push(`{ ?g wdt:P1733 "${input.steamAppId}" . }`);
	}
	if (input.igdbSlug && /^[a-z0-9-]+$/.test(input.igdbSlug)) {
		matches.push(`{ ?g wdt:P5794 "${input.igdbSlug}" . }`);
	}
	if (!matches.length) return null;
	return `SELECT ?awardLabel ?status ?year WHERE {
  ${matches.join(" UNION ")}
  { ?g p:P166 ?s . ?s ps:P166 ?award . BIND("won" AS ?status) . OPTIONAL { ?s pq:P585 ?year } }
  UNION { ?g p:P1411 ?s . ?s ps:P1411 ?award . BIND("nominated" AS ?status) . OPTIONAL { ?s pq:P585 ?year } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

type WikidataGet = (query: string) => Promise<unknown | null>;

type AwardsInput = {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
};

export async function loadGameAwards(
	input: AwardsInput & { wikidata: WikidataGet },
): Promise<GameAwardEntry[]> {
	const rows = (await igdbWithRetry(
		input.igdb,
		"games",
		`fields slug; where id = ${input.igdbId};`,
	)) as { slug?: string | null }[] | null;
	if (rows == null && input.steamAppId == null) {
		throw new Error(`IGDB slug for game ${input.igdbId} unavailable`);
	}
	const query = wikidataAwardsQuery({
		steamAppId: input.steamAppId,
		igdbSlug: rows?.[0]?.slug ?? null,
	});
	if (!query) return [];
	const json = await input.wikidata(query);
	// Throw so a Wikidata outage is not cached for a day as "no awards".
	if (json == null) {
		throw new Error(`Wikidata awards for game ${input.igdbId} unavailable`);
	}
	return parseWikidataGameAwards(json);
}

const awardsMemory = new BoundedTtlCache<GameAwardEntry[]>(
	AWARDS_TTL_SEC * 1000,
	500,
);

/** Cached a day; `null` on an outage, so the page hides the section. */
export async function fetchGameAwards(
	input: AwardsInput,
): Promise<GameAwardEntry[] | null> {
	const key = `${input.igdbId}:${input.steamAppId ?? ""}`;
	const hit = awardsMemory.get(key);
	if (hit) return hit;
	try {
		const awards = await cachedRead(
			await cacheRedis(),
			`sense:game-awards:v1:${key}`,
			AWARDS_TTL_SEC,
			() =>
				loadGameAwards({
					...input,
					wikidata: (query) =>
						fetchWikidataJson(query, {
							userAgent: WIKIDATA_USER_AGENT,
							timeoutMs: WIKIDATA_TIMEOUT_MS,
						}),
				}),
		);
		awardsMemory.set(key, awards);
		return awards;
	} catch (error) {
		console.error(`[games] awards for ${input.igdbId}`, error);
		return null;
	}
}
