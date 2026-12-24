/**
 * Client shapes for `GET /api/movies|tv/:id/franchise` (watch order section).
 * Spec: `docs/superpowers/specs/2026-12-02-franchise-watch-order-design.md`.
 */

export type FranchiseOrderKind =
	| "release"
	| "saga"
	| "chronological"
	| "intended";

export type FranchiseEntry = {
	kind: "movie" | "tv";
	tmdbId: number;
	title: string;
	posterPath: string | null;
	/** ISO `yyyy-mm-dd`, or null when unannounced. */
	date: string | null;
};

export type FranchiseOrder = {
	kind: FranchiseOrderKind;
	note?: string;
	keys: string[];
};

export type FranchiseGroup = {
	id: string;
	name: string;
	source: "curated" | "tmdb" | "wikidata";
	entries: FranchiseEntry[];
	orders: FranchiseOrder[];
};

export type FranchiseResponse = {
	groups: FranchiseGroup[];
	/** Entry keys the signed-in patron has a diary log for. */
	seenKeys: string[];
};

const ORDER_KINDS = new Set<FranchiseOrderKind>([
	"release",
	"saga",
	"chronological",
	"intended",
]);

export function franchiseEntryKey(
	kind: "movie" | "tv",
	tmdbId: number,
): string {
	return `${kind}:${tmdbId}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: null;
}

function normalizeDate(value: unknown): string | null {
	// Eden can turn date-like strings into `Date` at runtime — normalize back.
	if (value instanceof Date) {
		return Number.isNaN(value.getTime())
			? null
			: value.toISOString().slice(0, 10);
	}
	return typeof value === "string" ? value.slice(0, 10) : null;
}

function normalizeEntry(raw: unknown): FranchiseEntry | null {
	const r = asRecord(raw);
	if (!r) return null;
	const kind = r.kind === "tv" ? "tv" : r.kind === "movie" ? "movie" : null;
	const tmdbId = Number(r.tmdbId);
	if (!kind || !Number.isInteger(tmdbId) || typeof r.title !== "string") {
		return null;
	}
	return {
		kind,
		tmdbId,
		title: r.title,
		posterPath: typeof r.posterPath === "string" ? r.posterPath : null,
		date: normalizeDate(r.date),
	};
}

function normalizeOrder(raw: unknown): FranchiseOrder | null {
	const r = asRecord(raw);
	if (!r || !ORDER_KINDS.has(r.kind as FranchiseOrderKind)) return null;
	if (!Array.isArray(r.keys)) return null;
	return {
		kind: r.kind as FranchiseOrderKind,
		...(typeof r.note === "string" ? { note: r.note } : {}),
		keys: r.keys.filter((k): k is string => typeof k === "string"),
	};
}

function normalizeGroup(raw: unknown): FranchiseGroup | null {
	const r = asRecord(raw);
	if (!r || typeof r.id !== "string" || typeof r.name !== "string") {
		return null;
	}
	const entries = (Array.isArray(r.entries) ? r.entries : [])
		.map(normalizeEntry)
		.filter((e): e is FranchiseEntry => e !== null);
	const orders = (Array.isArray(r.orders) ? r.orders : [])
		.map(normalizeOrder)
		.filter((o): o is FranchiseOrder => o !== null);
	if (entries.length < 2 || orders.length === 0) return null;
	const source =
		r.source === "curated" || r.source === "tmdb" ? r.source : "wikidata";
	return { id: r.id, name: r.name, source, entries, orders };
}

/** Defensive parse of the API payload — drops malformed groups. */
export function normalizeFranchiseResponse(raw: unknown): FranchiseResponse {
	const r = asRecord(raw);
	return {
		groups: (Array.isArray(r?.groups) ? r.groups : [])
			.map(normalizeGroup)
			.filter((g): g is FranchiseGroup => g !== null),
		seenKeys: (Array.isArray(r?.seenKeys) ? r.seenKeys : []).filter(
			(k): k is string => typeof k === "string",
		),
	};
}

/** A group's entries in the given order (keys without an entry are skipped). */
export function orderedFranchiseEntries(
	group: FranchiseGroup,
	order: FranchiseOrder,
): FranchiseEntry[] {
	const byKey = new Map(
		group.entries.map((e) => [franchiseEntryKey(e.kind, e.tmdbId), e]),
	);
	return order.keys
		.map((k) => byKey.get(k))
		.filter((e): e is FranchiseEntry => e !== undefined);
}
