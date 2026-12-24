/**
 * Wikidata franchise groups for a film or series by TMDb id:
 * P179 *part of the series* (with P1545 ordinals) and P8345 *media franchise*.
 * Members are kept only when they carry a TMDb movie (P4947) or TV (P4983) id.
 * Failures and timeouts return `[]` so detail pages still render.
 */

import {
	type FranchiseCandidate,
	type FranchiseListingKind,
	franchiseEntryKey,
} from "./franchise-groups";

const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const USER_AGENT = "Sense/1.0 (franchise watch order)";
const TIMEOUT_MS = 5000;

export type SparqlBinding = Record<string, { value: string } | undefined>;

export function buildFranchiseSparql(
	kind: FranchiseListingKind,
	tmdbId: number,
): string {
	const prop = kind === "tv" ? "P4983" : "P4947";
	return `
SELECT ?group ?groupLabel ?type ?mMovie ?mTv ?ord WHERE {
  ?item wdt:${prop} "${Math.trunc(tmdbId)}" .
  {
    ?item wdt:P179 ?group . BIND("series" AS ?type)
    ?member p:P179 ?st . ?st ps:P179 ?group . OPTIONAL { ?st pq:P1545 ?ord }
  } UNION {
    ?item wdt:P8345 ?group . BIND("franchise" AS ?type)
    ?member wdt:P8345 ?group .
  }
  OPTIONAL { ?member wdt:P4947 ?mMovie }
  OPTIONAL { ?member wdt:P4983 ?mTv }
  FILTER(BOUND(?mMovie) || BOUND(?mTv))
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`.trim();
}

function qidFromUri(uri: string): string {
	return uri.slice(uri.lastIndexOf("/") + 1);
}

function memberKey(row: SparqlBinding): string | null {
	const movieId = Number(row.mMovie?.value);
	if (Number.isInteger(movieId) && movieId > 0) {
		return franchiseEntryKey("movie", movieId);
	}
	const tvId = Number(row.mTv?.value);
	if (Number.isInteger(tvId) && tvId > 0) {
		return franchiseEntryKey("tv", tvId);
	}
	return null;
}

/** Folds SPARQL rows into one candidate per Wikidata group. */
export function franchiseCandidatesFromBindings(
	bindings: readonly SparqlBinding[],
): FranchiseCandidate[] {
	const groups = new Map<
		string,
		{ name: string; members: Set<string>; ordinals: Map<string, number> }
	>();

	for (const row of bindings) {
		const uri = row.group?.value;
		const key = memberKey(row);
		if (!uri || !key) continue;
		const qid = qidFromUri(uri);

		let group = groups.get(qid);
		if (!group) {
			group = {
				name: row.groupLabel?.value ?? qid,
				members: new Set(),
				ordinals: new Map(),
			};
			groups.set(qid, group);
		}
		group.members.add(key);
		const ord = Number(row.ord?.value);
		if (row.type?.value === "series" && row.ord && Number.isFinite(ord)) {
			group.ordinals.set(key, ord);
		}
	}

	return [...groups.entries()].map(([qid, g]) => ({
		id: `wd:${qid}`,
		name: g.name,
		source: "wikidata" as const,
		memberKeys: [...g.members],
		...(g.ordinals.size > 0 ? { ordinals: g.ordinals } : {}),
	}));
}

export async function fetchWikidataFranchiseCandidates(
	kind: FranchiseListingKind,
	tmdbId: number,
): Promise<FranchiseCandidate[]> {
	const url = new URL(WIKIDATA_SPARQL);
	url.searchParams.set("query", buildFranchiseSparql(kind, tmdbId));
	url.searchParams.set("format", "json");
	try {
		const res = await fetch(url, {
			headers: {
				Accept: "application/sparql-results+json",
				"User-Agent": USER_AGENT,
			},
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) return [];
		const json = (await res.json()) as {
			results?: { bindings?: SparqlBinding[] };
		};
		return franchiseCandidatesFromBindings(json.results?.bindings ?? []);
	} catch {
		return [];
	}
}
