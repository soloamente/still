import { BoundedTtlCache } from "./bounded-ttl-cache";
import { cachedRead, cacheRedis } from "./redis-cache";

/**
 * Game Info-tab extras that change rarely and come from three sources:
 * IGDB (modes, critic score, series, DLC), Steam (Metacritic, review summary)
 * and Wikidata (awards, matched by Steam app id or IGDB slug).
 */

const EXTRAS_TTL_SEC = 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 8000;
const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const WIKIDATA_USER_AGENT = "Sense/1.0 (game detail awards)";

export type GameRelatedGame = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

export type GameSeriesEntry = GameRelatedGame & { isCurrent: boolean };

export type GameAwardEntry = {
	/** "The Game Awards", "Golden Joystick Awards"… */
	ceremony: string;
	/** "Game of the Year" — null when Wikidata only names the award. */
	category: string | null;
	status: "won" | "nominated";
	year: number | null;
};

export type GameMultiplayer = {
	onlineCoop: boolean;
	localCoop: boolean;
	splitscreen: boolean;
	lanCoop: boolean;
	dropIn: boolean;
	campaignCoop: boolean;
	/** Most players online (competitive or co-op), when IGDB knows. */
	onlineMax: number | null;
	/** Most players on one console/PC. */
	localMax: number | null;
};

export type GameCriticScores = {
	metacritic: { score: number; url: string | null } | null;
	/** IGDB's average of press reviews (0–100). */
	critics: { score: number; count: number } | null;
	/** IGDB player rating (0–100). */
	players: { score: number; count: number } | null;
	/** Steam's own verdict, e.g. "Very Positive". */
	steam: { label: string; positivePercent: number; total: number } | null;
};

export type GameDetailExtras = {
	modes: string[];
	perspectives: string[];
	multiplayer: GameMultiplayer | null;
	critics: GameCriticScores;
	awards: GameAwardEntry[];
	series: { name: string; games: GameSeriesEntry[] } | null;
	related: {
		expansions: GameRelatedGame[];
		dlcs: GameRelatedGame[];
		standalone: GameRelatedGame[];
		remakes: GameRelatedGame[];
		remasters: GameRelatedGame[];
	};
};

type IgdbRef = {
	id?: number;
	name?: string | null;
	first_release_date?: number | null;
	cover?: { image_id?: string | null } | null;
};

type IgdbMultiplayerMode = {
	campaigncoop?: boolean;
	dropin?: boolean;
	lancoop?: boolean;
	offlinecoop?: boolean;
	offlinecoopmax?: number;
	offlinemax?: number;
	onlinecoop?: boolean;
	onlinecoopmax?: number;
	onlinemax?: number;
	splitscreen?: boolean;
};

export type IgdbExtrasPayload = {
	slug?: string | null;
	game_modes?: { name?: string | null }[];
	player_perspectives?: { name?: string | null }[];
	multiplayer_modes?: IgdbMultiplayerMode[];
	aggregated_rating?: number | null;
	aggregated_rating_count?: number | null;
	rating?: number | null;
	rating_count?: number | null;
	collections?: { id?: number; name?: string | null }[];
	dlcs?: IgdbRef[];
	expansions?: IgdbRef[];
	standalone_expansions?: IgdbRef[];
	remakes?: IgdbRef[];
	remasters?: IgdbRef[];
};

const RELATED_FIELDS = ["name", "cover.image_id", "first_release_date"];
const RELATED_KEYS = [
	"dlcs",
	"expansions",
	"standalone_expansions",
	"remakes",
	"remasters",
] as const;

/** One IGDB `games` query for everything on the Info tab. */
export const IGDB_EXTRAS_FIELDS = [
	"slug",
	"game_modes.name",
	"player_perspectives.name",
	"multiplayer_modes.campaigncoop",
	"multiplayer_modes.dropin",
	"multiplayer_modes.lancoop",
	"multiplayer_modes.offlinecoop",
	"multiplayer_modes.offlinecoopmax",
	"multiplayer_modes.offlinemax",
	"multiplayer_modes.onlinecoop",
	"multiplayer_modes.onlinecoopmax",
	"multiplayer_modes.onlinemax",
	"multiplayer_modes.splitscreen",
	"aggregated_rating",
	"aggregated_rating_count",
	"rating",
	"rating_count",
	"collections.name",
	...RELATED_KEYS.flatMap((key) =>
		RELATED_FIELDS.map((field) => `${key}.${field}`),
	),
].join(",");

function igdbCoverUrl(imageId: string | null | undefined): string | null {
	const id = imageId?.trim();
	return id
		? `https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${id}.jpg`
		: null;
}

function yearFromUnix(seconds: number | null | undefined): number | null {
	if (seconds == null || !Number.isFinite(seconds)) return null;
	return new Date(seconds * 1000).getUTCFullYear();
}

export function mapIgdbRelated(
	refs: readonly IgdbRef[] | undefined,
): GameRelatedGame[] {
	const out: GameRelatedGame[] = [];
	for (const ref of refs ?? []) {
		const title = ref.name?.trim();
		if (typeof ref.id !== "number" || !title) continue;
		out.push({
			igdbId: ref.id,
			title,
			year: yearFromUnix(ref.first_release_date),
			coverUrl: igdbCoverUrl(ref.cover?.image_id),
		});
	}
	// Oldest first reads as a timeline; undated entries last.
	return out.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
}

function names(
	list: readonly { name?: string | null }[] | undefined,
): string[] {
	return [
		...new Set(
			(list ?? [])
				.map((entry) => entry.name?.trim())
				.filter((name): name is string => Boolean(name)),
		),
	];
}

function maxOf(values: (number | undefined)[]): number | null {
	const numbers = values.filter(
		(value): value is number => typeof value === "number" && value > 1,
	);
	return numbers.length ? Math.max(...numbers) : null;
}

export function mapIgdbMultiplayer(
	modes: readonly IgdbMultiplayerMode[] | undefined,
): GameMultiplayer | null {
	if (!modes?.length) return null;
	const any = (key: keyof IgdbMultiplayerMode) =>
		modes.some((mode) => mode[key] === true);
	const result: GameMultiplayer = {
		onlineCoop: any("onlinecoop"),
		localCoop: any("offlinecoop"),
		splitscreen: any("splitscreen"),
		lanCoop: any("lancoop"),
		dropIn: any("dropin"),
		campaignCoop: any("campaigncoop"),
		onlineMax: maxOf(
			modes.flatMap((mode) => [mode.onlinemax, mode.onlinecoopmax]),
		),
		localMax: maxOf(
			modes.flatMap((mode) => [mode.offlinemax, mode.offlinecoopmax]),
		),
	};
	const hasAnything =
		Object.values(result).some((value) => value === true) ||
		result.onlineMax != null ||
		result.localMax != null;
	return hasAnything ? result : null;
}

function score(
	value: number | null | undefined,
	count: number | null | undefined,
): { score: number; count: number } | null {
	if (value == null || !Number.isFinite(value) || !count) return null;
	return { score: Math.round(value), count };
}

/** Steam `appreviews?json=1&num_per_page=0` → overall verdict. */
export function parseSteamReviewSummary(
	json: unknown,
): GameCriticScores["steam"] {
	const summary = (json as { query_summary?: Record<string, unknown> } | null)
		?.query_summary;
	const total = Number(summary?.total_reviews);
	const positive = Number(summary?.total_positive);
	const label =
		typeof summary?.review_score_desc === "string"
			? summary.review_score_desc.trim()
			: "";
	if (!label || !Number.isFinite(total) || total <= 0) return null;
	// Too few reviews: Steam says "3 user reviews" instead of a verdict.
	if (/user reviews?/i.test(label)) return null;
	return {
		label,
		positivePercent: Math.round((positive / total) * 100),
		total,
	};
}

/** Steam `appdetails?filters=metacritic` → score and review link. */
export function parseSteamMetacritic(
	json: unknown,
	appId: number,
): GameCriticScores["metacritic"] {
	const data = (
		json as Record<
			string,
			{ data?: { metacritic?: { score?: number; url?: string } } }
		> | null
	)?.[String(appId)]?.data?.metacritic;
	if (typeof data?.score !== "number" || data.score <= 0) return null;
	return {
		score: data.score,
		url:
			typeof data.url === "string" && data.url.startsWith("https://")
				? data.url
				: null,
	};
}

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

async function getJson(
	url: URL | string,
	init?: RequestInit,
): Promise<unknown> {
	try {
		const res = await fetch(url, {
			...init,
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		if (!res.ok) return null;
		return await res.json();
	} catch {
		return null;
	}
}

async function fetchWikidataGameAwards(input: {
	steamAppId: number | null;
	igdbSlug: string | null;
}): Promise<GameAwardEntry[]> {
	const query = wikidataAwardsQuery(input);
	if (!query) return [];
	const url = new URL(WIKIDATA_SPARQL);
	url.searchParams.set("query", query);
	url.searchParams.set("format", "json");
	const json = await getJson(url, {
		headers: {
			Accept: "application/sparql-results+json",
			"User-Agent": WIKIDATA_USER_AGENT,
		},
	});
	return parseWikidataGameAwards(json);
}

async function fetchSteamMetacritic(
	steamAppId: number,
): Promise<GameCriticScores["metacritic"]> {
	const details = await getJson(
		`https://store.steampowered.com/api/appdetails?appids=${steamAppId}&filters=metacritic`,
	);
	return parseSteamMetacritic(details, steamAppId);
}

const STEAM_VERDICT_TTL_MS = 6 * 60 * 60 * 1000;
const STEAM_VERDICT_RETRY_MS = 15 * 60 * 1000;
const steamVerdictMemory = new BoundedTtlCache<{
	at: number;
	value: GameCriticScores["steam"];
	failed: boolean;
}>(STEAM_VERDICT_TTL_MS, 1000);

/**
 * Steam's review verdict, kept apart from the day-long extras cache: Steam
 * sometimes redirects this endpoint, and a miss should retry soon.
 */
async function fetchSteamReviewVerdict(
	steamAppId: number,
): Promise<GameCriticScores["steam"]> {
	const key = String(steamAppId);
	const hit = steamVerdictMemory.get(key);
	if (hit && (!hit.failed || Date.now() - hit.at < STEAM_VERDICT_RETRY_MS)) {
		return hit.value;
	}
	const json = await getJson(
		`https://store.steampowered.com/appreviews/${steamAppId}?json=1&language=all&purchase_type=all&num_per_page=0`,
	);
	const value = parseSteamReviewSummary(json);
	steamVerdictMemory.set(key, { at: Date.now(), value, failed: json == null });
	return value;
}

export type IgdbPost = (path: string, body: string) => Promise<unknown | null>;

/** Main games in the same IGDB collection (the series), oldest first. */
async function fetchSeries(
	igdb: IgdbPost,
	collection: { id?: number; name?: string | null } | undefined,
	currentId: number,
): Promise<GameDetailExtras["series"]> {
	if (typeof collection?.id !== "number") return null;
	const rows = (await igdb(
		"games",
		`fields name,cover.image_id,first_release_date; where collections = (${collection.id}) & game_type = (0,8,9); sort first_release_date asc; limit 40;`,
	)) as IgdbRef[] | null;
	const games: GameSeriesEntry[] = mapIgdbRelated(rows ?? []).map((game) => ({
		...game,
		isCurrent: game.igdbId === currentId,
	}));
	// A series of one is just this game.
	if (games.filter((game) => !game.isCurrent).length === 0) return null;
	return { name: collection.name?.trim() || "Series", games };
}

async function loadGameDetailExtras(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
}): Promise<GameDetailExtras> {
	const rows = (await input.igdb(
		"games",
		`fields ${IGDB_EXTRAS_FIELDS}; where id = ${input.igdbId};`,
	)) as IgdbExtrasPayload[] | null;
	if (rows == null) {
		// Throw so an IGDB outage is not cached for a day as "nothing".
		throw new Error(`IGDB extras for game ${input.igdbId} unavailable`);
	}
	const payload = rows[0] ?? {};
	const [series, metacritic, awards] = await Promise.all([
		fetchSeries(input.igdb, payload.collections?.[0], input.igdbId),
		input.steamAppId != null
			? fetchSteamMetacritic(input.steamAppId)
			: Promise.resolve(null),
		fetchWikidataGameAwards({
			steamAppId: input.steamAppId,
			igdbSlug: payload.slug ?? null,
		}),
	]);
	return {
		modes: names(payload.game_modes),
		perspectives: names(payload.player_perspectives),
		multiplayer: mapIgdbMultiplayer(payload.multiplayer_modes),
		critics: {
			metacritic,
			critics: score(
				payload.aggregated_rating,
				payload.aggregated_rating_count,
			),
			players: score(payload.rating, payload.rating_count),
			// Filled per request — see fetchSteamReviewVerdict.
			steam: null,
		},
		awards,
		series,
		related: {
			expansions: mapIgdbRelated(payload.expansions),
			dlcs: mapIgdbRelated(payload.dlcs),
			standalone: mapIgdbRelated(payload.standalone_expansions),
			remakes: mapIgdbRelated(payload.remakes),
			remasters: mapIgdbRelated(payload.remasters),
		},
	};
}

const extrasMemory = new BoundedTtlCache<GameDetailExtras>(
	EXTRAS_TTL_SEC * 1000,
	500,
);

/** Cached a day — these change about as often as a game gets a new award. */
export async function fetchGameDetailExtras(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
}): Promise<GameDetailExtras | null> {
	const key = `${input.igdbId}:${input.steamAppId ?? ""}`;
	const withVerdict = async (
		extras: GameDetailExtras,
	): Promise<GameDetailExtras> =>
		input.steamAppId == null
			? extras
			: {
					...extras,
					critics: {
						...extras.critics,
						steam: await fetchSteamReviewVerdict(input.steamAppId),
					},
				};
	const hit = extrasMemory.get(key);
	if (hit) return withVerdict(hit);
	try {
		const extras = await cachedRead(
			await cacheRedis(),
			`sense:game-extras:v1:${key}`,
			EXTRAS_TTL_SEC,
			() => loadGameDetailExtras(input),
		);
		extrasMemory.set(key, extras);
		return withVerdict(extras);
	} catch (error) {
		console.error(`[games] extras for ${input.igdbId}`, error);
		return null;
	}
}
