/**
 * Franchise / watch-order groups for a film or series detail page.
 * Spec: `docs/superpowers/specs/2026-12-02-franchise-watch-order-design.md`.
 *
 * Priority: curated file → TMDb collection (films) → Wikidata series/franchise.
 * Entry metadata comes from narrow `movie` / `tv` columns (never `tmdb_json`
 * rows), then bare TMDb lookups for titles not cached yet.
 */

import { db, log, movie, tv } from "@still/db";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { curatedFranchisesFor } from "./franchise-curated-orders";
import {
	buildFranchiseGroup,
	type FranchiseCandidate,
	type FranchiseEntry,
	type FranchiseGroup,
	type FranchiseListingKind,
	franchiseEntryKey,
	parseFranchiseEntryKey,
	selectFranchiseCandidates,
} from "./franchise-groups";
import { fetchWikidataFranchiseCandidates } from "./franchise-wikidata";
import { getRealtimeRedis } from "./realtime-redis";
import { tmdbApi } from "./tmdb";

export type FranchiseResponse = { groups: FranchiseGroup[] };

const CACHE_TTL_SECONDS = 60 * 60 * 24 * 7;
const MAX_TMDB_LOOKUPS = 60;
const TMDB_LOOKUP_CONCURRENCY = 4;

const memoryCache = new Map<
	string,
	{ value: FranchiseResponse; expiresAt: number }
>();

function cacheKey(kind: FranchiseListingKind, tmdbId: number): string {
	return `sense:franchise:${kind}:${tmdbId}:v1`;
}

function isoDate(value: Date | string | null | undefined): string | null {
	if (!value) return null;
	const d = value instanceof Date ? value : new Date(value);
	return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function curatedCandidates(currentKey: string): FranchiseCandidate[] {
	return curatedFranchisesFor(currentKey).map((f) => {
		const orders = Object.entries(f.orders).flatMap(([kind, order]) =>
			order
				? [
						{
							kind: kind as "chronological" | "intended",
							...(order.note ? { note: order.note } : {}),
							keys: order.entries,
						},
					]
				: [],
		);
		return {
			id: `curated:${f.id}`,
			name: f.name,
			source: "curated" as const,
			memberKeys: [...new Set(orders.flatMap((o) => o.keys))],
			curatedOrders: orders,
		};
	});
}

type CollectionCandidate = {
	candidate: FranchiseCandidate;
	entries: FranchiseEntry[];
};

/** TMDb collection candidate + entry metadata from the collection's parts. */
async function tmdbCollectionCandidate(
	movieId: number,
): Promise<CollectionCandidate | null> {
	const [row] = await db
		.select({
			collectionId: sql<
				string | null
			>`${movie.tmdbJson}->'belongs_to_collection'->>'id'`,
		})
		.from(movie)
		.where(eq(movie.tmdbId, movieId))
		.limit(1);
	const collectionId = Number(row?.collectionId);
	if (!Number.isInteger(collectionId) || collectionId <= 0) return null;

	try {
		const collection = await tmdbApi.collection(collectionId);
		const parts = (collection.parts ?? []).filter((p) => p?.id && p.title);
		if (!collection.name || parts.length === 0) return null;
		const entries = parts.map((p) => ({
			kind: "movie" as const,
			tmdbId: p.id,
			title: p.title,
			posterPath: p.poster_path ?? null,
			date: isoDate(p.release_date || null),
		}));
		return {
			candidate: {
				id: `tmdb:${collectionId}`,
				name: collection.name,
				source: "tmdb",
				memberKeys: entries.map((e) => franchiseEntryKey("movie", e.tmdbId)),
			},
			entries,
		};
	} catch {
		return null;
	}
}

async function entriesFromCache(
	keys: readonly string[],
): Promise<FranchiseEntry[]> {
	const parsed = keys.map(parseFranchiseEntryKey).filter((k) => k !== null);
	const movieIds = parsed
		.filter((k) => k.kind === "movie")
		.map((k) => k.tmdbId);
	const tvIds = parsed.filter((k) => k.kind === "tv").map((k) => k.tmdbId);

	const [movies, shows] = await Promise.all([
		movieIds.length
			? db
					.select({
						tmdbId: movie.tmdbId,
						title: movie.title,
						posterPath: movie.posterPath,
						releaseDate: movie.releaseDate,
					})
					.from(movie)
					.where(inArray(movie.tmdbId, movieIds))
			: [],
		tvIds.length
			? db
					.select({
						tmdbId: tv.tmdbId,
						title: tv.title,
						posterPath: tv.posterPath,
						firstAirDate: tv.firstAirDate,
					})
					.from(tv)
					.where(inArray(tv.tmdbId, tvIds))
			: [],
	]);

	return [
		...movies.map((m) => ({
			kind: "movie" as const,
			tmdbId: m.tmdbId,
			title: m.title,
			posterPath: m.posterPath,
			date: isoDate(m.releaseDate),
		})),
		...shows.map((s) => ({
			kind: "tv" as const,
			tmdbId: s.tmdbId,
			title: s.title,
			posterPath: s.posterPath,
			date: isoDate(s.firstAirDate),
		})),
	];
}

async function entryFromTmdb(key: string): Promise<FranchiseEntry | null> {
	const ref = parseFranchiseEntryKey(key);
	if (!ref) return null;
	try {
		if (ref.kind === "movie") {
			const m = await tmdbApi.movieBasic(ref.tmdbId);
			if (!m?.title) return null;
			return {
				kind: "movie",
				tmdbId: ref.tmdbId,
				title: m.title,
				posterPath: m.poster_path ?? null,
				date: isoDate(m.release_date || null),
			};
		}
		const s = await tmdbApi.tvBasic(ref.tmdbId);
		if (!s?.name) return null;
		return {
			kind: "tv",
			tmdbId: ref.tmdbId,
			title: s.name,
			posterPath: s.poster_path ?? null,
			date: isoDate(s.first_air_date || null),
		};
	} catch {
		return null;
	}
}

async function entriesFromTmdb(
	keys: readonly string[],
): Promise<FranchiseEntry[]> {
	const queue = keys.slice(0, MAX_TMDB_LOOKUPS);
	const out: FranchiseEntry[] = [];
	const worker = async () => {
		for (let key = queue.shift(); key; key = queue.shift()) {
			const entry = await entryFromTmdb(key);
			if (entry) out.push(entry);
		}
	};
	await Promise.all(Array.from({ length: TMDB_LOOKUP_CONCURRENCY }, worker));
	return out;
}

function addEntries(
	map: Map<string, FranchiseEntry>,
	entries: readonly FranchiseEntry[],
): void {
	for (const e of entries) map.set(franchiseEntryKey(e.kind, e.tmdbId), e);
}

/** Uncached build of a title's franchise groups. */
export async function buildFranchiseResponse(
	kind: FranchiseListingKind,
	tmdbId: number,
): Promise<FranchiseResponse> {
	const currentKey = franchiseEntryKey(kind, tmdbId);
	const [collection, wikidata] = await Promise.all([
		kind === "movie" ? tmdbCollectionCandidate(tmdbId) : null,
		fetchWikidataFranchiseCandidates(kind, tmdbId),
	]);

	const candidates = selectFranchiseCandidates(
		[
			...curatedCandidates(currentKey),
			...(collection ? [collection.candidate] : []),
			...wikidata,
		],
		currentKey,
	);
	if (candidates.length === 0) return { groups: [] };

	const entriesByKey = new Map<string, FranchiseEntry>();
	addEntries(entriesByKey, collection?.entries ?? []);
	const wanted = [...new Set(candidates.flatMap((c) => c.memberKeys))];
	addEntries(
		entriesByKey,
		await entriesFromCache(wanted.filter((k) => !entriesByKey.has(k))),
	);
	addEntries(
		entriesByKey,
		await entriesFromTmdb(wanted.filter((k) => !entriesByKey.has(k))),
	);

	const groups = candidates
		.map((c) => buildFranchiseGroup(c, entriesByKey))
		.filter((g): g is FranchiseGroup => g !== null);
	return { groups };
}

/** Cached franchise groups (Redis, else in-process) — 7 days. */
export async function resolveFranchise(
	kind: FranchiseListingKind,
	tmdbId: number,
): Promise<FranchiseResponse> {
	const key = cacheKey(kind, tmdbId);
	const redis = getRealtimeRedis();
	if (redis) {
		try {
			const cached = await redis.get<FranchiseResponse>(key);
			if (cached?.groups) return cached;
		} catch {
			// Redis unavailable — build fresh.
		}
	} else {
		const hit = memoryCache.get(key);
		if (hit && hit.expiresAt > Date.now()) return hit.value;
	}

	const value = await buildFranchiseResponse(kind, tmdbId);

	if (redis) {
		try {
			await redis.set(key, value, { ex: CACHE_TTL_SECONDS });
		} catch {
			// best-effort
		}
	} else {
		memoryCache.set(key, {
			value,
			expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000,
		});
	}
	return value;
}

/** Entry keys of the response the patron has a live diary log for. */
export async function franchiseSeenKeys(
	userId: string,
	response: FranchiseResponse,
): Promise<string[]> {
	const entries = response.groups.flatMap((g) => g.entries);
	const movieIds = [
		...new Set(entries.filter((e) => e.kind === "movie").map((e) => e.tmdbId)),
	];
	const tvIds = [
		...new Set(entries.filter((e) => e.kind === "tv").map((e) => e.tmdbId)),
	];
	if (movieIds.length === 0 && tvIds.length === 0) return [];

	const idFilters = [
		...(movieIds.length ? [inArray(log.movieId, movieIds)] : []),
		...(tvIds.length ? [inArray(log.tvId, tvIds)] : []),
	];
	const rows = await db
		.selectDistinct({ movieId: log.movieId, tvId: log.tvId })
		.from(log)
		.where(
			and(eq(log.userId, userId), isNull(log.removedAt), or(...idFilters)),
		);
	return rows.flatMap((r) => {
		if (r.movieId) return [franchiseEntryKey("movie", r.movieId)];
		if (r.tvId) return [franchiseEntryKey("tv", r.tvId)];
		return [];
	});
}
