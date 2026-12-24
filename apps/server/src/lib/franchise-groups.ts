/**
 * Pure franchise / watch-order shaping — no I/O. Resolver:
 * `franchise-resolve.ts`. Spec:
 * `docs/superpowers/specs/2026-12-02-franchise-watch-order-design.md`.
 */

export type FranchiseListingKind = "movie" | "tv";

export type FranchiseOrderKind =
	| "release"
	| "saga"
	| "chronological"
	| "intended";

export type FranchiseEntry = {
	kind: FranchiseListingKind;
	tmdbId: number;
	title: string;
	posterPath: string | null;
	/** ISO `yyyy-mm-dd`; null when unknown or unannounced. */
	date: string | null;
};

export type FranchiseOrder = {
	kind: FranchiseOrderKind;
	note?: string;
	/** `${kind}:${tmdbId}` in watch order. */
	keys: string[];
};

export type FranchiseGroupSource = "curated" | "tmdb" | "wikidata";

export type FranchiseGroup = {
	id: string;
	name: string;
	source: FranchiseGroupSource;
	entries: FranchiseEntry[];
	orders: FranchiseOrder[];
};

/** A group before entry metadata is attached. */
export type FranchiseCandidate = {
	id: string;
	name: string;
	source: FranchiseGroupSource;
	memberKeys: readonly string[];
	/** Wikidata series ordinal (P1545) per member key. */
	ordinals?: ReadonlyMap<string, number>;
	curatedOrders?: readonly {
		kind: "chronological" | "intended";
		note?: string;
		keys: readonly string[];
	}[];
};

export const FRANCHISE_MAX_GROUPS = 4;
/** Wikidata groups larger than this are a universe, not a watch order. */
export const FRANCHISE_MAX_GROUP_SIZE = 60;

export function franchiseEntryKey(
	kind: FranchiseListingKind,
	tmdbId: number,
): string {
	return `${kind}:${tmdbId}`;
}

export function parseFranchiseEntryKey(
	key: string,
): { kind: FranchiseListingKind; tmdbId: number } | null {
	const [kind, raw] = key.split(":");
	const tmdbId = Number(raw);
	if ((kind !== "movie" && kind !== "tv") || !Number.isInteger(tmdbId)) {
		return null;
	}
	if (tmdbId <= 0) return null;
	return { kind, tmdbId };
}

function normalizeGroupName(name: string): string {
	return name
		.toLowerCase()
		.replace(/\bcollection\b/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
		.replace(/^the\s+/, "");
}

function memberSetKey(keys: readonly string[]): string {
	return [...new Set(keys)].sort().join(",");
}

/**
 * Keep groups that contain the current title and have ≥2 members, drop
 * duplicates (same members or same normalized name — the earlier, higher
 * priority group wins), keep the smallest and largest Wikidata groups, cap.
 * Input must already be in priority order: curated → TMDb → Wikidata.
 */
export function selectFranchiseCandidates(
	candidates: readonly FranchiseCandidate[],
	currentKey: string,
): FranchiseCandidate[] {
	const eligible = candidates.filter(
		(c) =>
			c.memberKeys.includes(currentKey) &&
			new Set(c.memberKeys).size >= 2 &&
			c.memberKeys.length <= FRANCHISE_MAX_GROUP_SIZE,
	);

	const nonWikidata = eligible.filter((c) => c.source !== "wikidata");
	const wikidata = [...eligible.filter((c) => c.source === "wikidata")].sort(
		(a, b) => a.memberKeys.length - b.memberKeys.length,
	);

	const picked: FranchiseCandidate[] = [];
	const seenMembers = new Set<string>();
	const seenNames = new Set<string>();
	const tryAdd = (c: FranchiseCandidate): boolean => {
		const members = memberSetKey(c.memberKeys);
		const name = normalizeGroupName(c.name);
		if (seenMembers.has(members) || seenNames.has(name)) return false;
		seenMembers.add(members);
		seenNames.add(name);
		picked.push(c);
		return true;
	};

	for (const c of nonWikidata) tryAdd(c);

	// Smallest (tight series) then largest (wide universe) Wikidata group.
	const firstAdded = wikidata.find((c) => tryAdd(c));
	for (const c of [...wikidata].reverse()) {
		if (c === firstAdded) break;
		if (tryAdd(c)) break;
	}

	return picked.slice(0, FRANCHISE_MAX_GROUPS);
}

/** Release order: by date, undated last, then title. */
export function releaseOrderKeys(entries: readonly FranchiseEntry[]): string[] {
	return [...entries]
		.sort((a, b) => {
			if (a.date && b.date && a.date !== b.date) {
				return a.date < b.date ? -1 : 1;
			}
			if (a.date && !b.date) return -1;
			if (!a.date && b.date) return 1;
			return a.title.localeCompare(b.title);
		})
		.map((e) => franchiseEntryKey(e.kind, e.tmdbId));
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((k, i) => k === b[i]);
}

/**
 * Attach entry metadata and derive the orders a group supports. Members with
 * no metadata are dropped; a group left with <2 entries returns null.
 */
export function buildFranchiseGroup(
	candidate: FranchiseCandidate,
	entriesByKey: ReadonlyMap<string, FranchiseEntry>,
): FranchiseGroup | null {
	const keys = [...new Set(candidate.memberKeys)].filter((k) =>
		entriesByKey.has(k),
	);
	if (keys.length < 2) return null;
	const entries = keys.map((k) => entriesByKey.get(k) as FranchiseEntry);
	const present = new Set(keys);

	const release = releaseOrderKeys(entries);
	const orders: FranchiseOrder[] = [{ kind: "release", keys: release }];

	const ordinals = candidate.ordinals;
	if (ordinals && keys.every((k) => ordinals.has(k))) {
		const saga = [...keys].sort(
			(a, b) => (ordinals.get(a) ?? 0) - (ordinals.get(b) ?? 0),
		);
		const distinct =
			new Set(keys.map((k) => ordinals.get(k))).size === keys.length;
		if (distinct && !sameOrder(saga, release)) {
			orders.push({ kind: "saga", keys: saga });
		}
	}

	for (const curated of candidate.curatedOrders ?? []) {
		const ordered = curated.keys.filter((k) => present.has(k));
		if (ordered.length < 2) continue;
		orders.push({
			kind: curated.kind,
			...(curated.note ? { note: curated.note } : {}),
			keys: ordered,
		});
	}

	return {
		id: candidate.id,
		name: candidate.name,
		source: candidate.source,
		entries,
		orders,
	};
}
