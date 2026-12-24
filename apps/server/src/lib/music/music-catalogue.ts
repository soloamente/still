import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { isInGenreFamily, type MusicGenreFamily } from "./music-genres";
import {
	type AlbumCard,
	coverUrlFromArchive,
	isMbid,
	limitPerArtist,
	topGenres,
} from "./music-map";
import {
	fetchAlbumMetadata,
	fetchArtistTags,
	fetchListenCounts,
	fetchPopularity,
	listenBrainz,
	type Popularity,
} from "./music-sources";

export const MUSIC_SLICES = ["popular", "new", "upcoming", "alltime"] as const;
export type MusicSlice = (typeof MUSIC_SLICES)[number];

const CATALOGUE_TTL_SEC = 6 * 60 * 60;
/** Albums kept per slice. Enough for a long scroll and for genre filters. */
const SLICE_SIZE = 600;
const RECENT_DAYS = 45;
const AHEAD_DAYS = 60;
const NEW_MIN_ARTIST_LISTENS = 100_000;
const UPCOMING_MIN_ARTIST_LISTENS = 10_000;
const MAX_PER_ARTIST = 2;

const memory = new BoundedTtlCache<AlbumCard[]>(10 * 60_000, 8);
const loading = new Map<MusicSlice, Promise<AlbumCard[]>>();

export function parseMusicSlice(raw: unknown): MusicSlice {
	return MUSIC_SLICES.find((slice) => slice === raw) ?? "popular";
}

export type SitewideAlbum = {
	release_group_mbid?: string | null;
	release_group_name?: string;
	artist_name?: string;
	artist_mbids?: string[];
	caa_id?: number | null;
	caa_release_mbid?: string | null;
	listen_count?: number;
};

export type FreshRelease = {
	release_group_mbid?: string | null;
	release_name?: string;
	artist_credit_name?: string;
	artist_mbids?: string[];
	caa_id?: number | null;
	caa_release_mbid?: string | null;
	listen_count?: number;
	release_date?: string;
	release_group_primary_type?: string;
	release_group_secondary_type?: string;
	release_tags?: string[];
};

export function mapSitewideAlbum(row: SitewideAlbum): AlbumCard | null {
	const id = row.release_group_mbid;
	const coverUrl = coverUrlFromArchive(row.caa_release_mbid, row.caa_id);
	if (!isMbid(id) || !row.release_group_name || !coverUrl) return null;
	return {
		id,
		title: row.release_group_name,
		artistName: row.artist_name ?? "Unknown artist",
		artistId: row.artist_mbids?.[0] ?? null,
		coverUrl,
		releaseDate: null,
		type: null,
		genres: [],
		listenCount: row.listen_count ?? null,
	};
}

export function mapFreshRelease(row: FreshRelease): AlbumCard | null {
	const id = row.release_group_mbid;
	const type = row.release_group_primary_type;
	const coverUrl = coverUrlFromArchive(row.caa_release_mbid, row.caa_id);
	if (!isMbid(id) || !row.release_name || !coverUrl) return null;
	if (type !== "Album" && type !== "EP") return null;
	// Radio sessions and bootlegs of one concert flood the list.
	if (row.release_group_secondary_type === "Live") return null;
	return {
		id,
		title: row.release_name,
		artistName: row.artist_credit_name ?? "Unknown artist",
		artistId: row.artist_mbids?.[0] ?? null,
		coverUrl,
		releaseDate: row.release_date ?? null,
		type,
		genres: (row.release_tags ?? [])
			.map((tag) => tag.toLowerCase())
			.slice(0, 6),
		listenCount: row.listen_count ?? null,
	};
}

async function readSitewide(
	range: "quarter" | "all_time",
): Promise<AlbumCard[]> {
	const answer = await listenBrainz<{
		payload?: { release_groups?: SitewideAlbum[] };
	}>("stats/sitewide/release-groups", { range, count: "1000" });
	return (answer.payload?.release_groups ?? []).flatMap(
		(row) => mapSitewideAlbum(row) ?? [],
	);
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * ListenBrainz lists every upload, mostly by people nobody has heard yet, and
 * new albums have no listens to rank by. How much an artist is played stands in.
 */
async function readFresh(when: "past" | "future"): Promise<AlbumCard[]> {
	const answer = await listenBrainz<{
		payload?: { releases?: FreshRelease[] };
	}>("explore/fresh-releases/", {
		days: String(when === "past" ? RECENT_DAYS : AHEAD_DAYS),
		past: String(when === "past"),
		future: String(when === "future"),
	});
	const now = Date.now();
	const today = new Date(now).toISOString().slice(0, 10);
	const cards = (answer.payload?.releases ?? []).flatMap((row) => {
		const card = mapFreshRelease(row);
		const isOut = (card?.releaseDate ?? "") <= today;
		return card?.releaseDate && isOut === (when === "past") ? [card] : [];
	});
	const listens = await fetchListenCounts("artist", [
		...new Set(cards.flatMap((card) => card.artistId ?? [])),
	]);
	const artistListens = (card: AlbumCard) =>
		listens.get(card.artistId ?? "") ?? 0;
	const byDate = (a: AlbumCard, b: AlbumCard) =>
		(a.releaseDate ?? "").localeCompare(b.releaseDate ?? "");
	if (when === "future") {
		return cards
			.filter((card) => artistListens(card) >= UPCOMING_MIN_ARTIST_LISTENS)
			.sort(byDate);
	}
	const weeksAgo = (card: AlbumCard) =>
		Math.floor((now - Date.parse(card.releaseDate ?? "")) / WEEK_MS);
	return cards
		.filter((card) => artistListens(card) >= NEW_MIN_ARTIST_LISTENS)
		.sort(
			(a, b) =>
				weeksAgo(a) - weeksAgo(b) || artistListens(b) - artistListens(a),
		);
}

/** Every artist's top album first, then the second ones, so one act can't lead the wall. */
export function spreadArtists(cards: readonly AlbumCard[]): AlbumCard[] {
	const seen = new Set<string>();
	const [first, later]: [AlbumCard[], AlbumCard[]] = [[], []];
	for (const card of cards) {
		const artist = card.artistId ?? card.artistName;
		(seen.has(artist) ? later : first).push(card);
		seen.add(artist);
	}
	return [...first, ...later];
}

/**
 * Fans replaying one album hundreds of times would fill the top of the wall.
 * Plays divided by the usual plays per listener is close to how many people it was.
 */
export function rankByListeners(
	cards: readonly AlbumCard[],
	popularity: ReadonlyMap<string, Popularity>,
): AlbumCard[] {
	const listeners = (card: AlbumCard) => {
		const known = popularity.get(card.id);
		if (!known || known.listens === 0) return 0;
		return (card.listenCount ?? 0) * (known.listeners / known.listens);
	};
	return [...cards].sort((a, b) => listeners(b) - listeners(a));
}

/** Genres from the artist for albums that have none. */
async function withArtistGenres(cards: AlbumCard[]): Promise<AlbumCard[]> {
	const missing = cards.flatMap((card) =>
		card.genres.length === 0 && card.artistId ? [card.artistId] : [],
	);
	if (missing.length === 0) return cards;
	const tags = await fetchArtistTags([...new Set(missing)]);
	return cards.map((card) =>
		card.genres.length > 0
			? card
			: {
					...card,
					genres: topGenres(tags.get(card.artistId ?? ""), {
						genresOnly: true,
					}),
				},
	);
}

/** Adds dates, types and genres. The wall still works without them. */
async function withMetadata(cards: AlbumCard[]): Promise<AlbumCard[]> {
	try {
		const metadata = await fetchAlbumMetadata(cards.map((card) => card.id));
		const known = cards.map((card) => {
			const found = metadata.get(card.id);
			if (!found) return card;
			const own = topGenres(found.tag?.release_group, { genresOnly: true });
			const genres =
				own.length > 0
					? own
					: topGenres(found.tag?.artist, { genresOnly: true });
			return {
				...card,
				genres: genres.length > 0 ? genres : card.genres,
				releaseDate: card.releaseDate ?? found.release_group?.date ?? null,
				type: card.type ?? found.release_group?.type ?? null,
			};
		});
		return await withArtistGenres(known);
	} catch (error) {
		console.warn("[music] catalogue metadata unavailable", error);
		return cards;
	}
}

async function buildSlice(slice: MusicSlice): Promise<AlbumCard[]> {
	if (slice === "new" || slice === "upcoming") {
		const fresh = await readFresh(slice === "new" ? "past" : "future");
		return withMetadata(
			limitPerArtist(fresh, MAX_PER_ARTIST).slice(0, SLICE_SIZE),
		);
	}
	const played = await readSitewide(
		slice === "popular" ? "quarter" : "all_time",
	);
	const ranked =
		slice === "popular"
			? rankByListeners(
					played,
					await fetchPopularity("release-group", [
						...new Set(played.map((card) => card.id)),
					]),
				)
			: played;
	const cards = await withMetadata(
		limitPerArtist(ranked, MAX_PER_ARTIST).slice(0, SLICE_SIZE),
	);
	// Only the metadata says which ones are singles.
	return spreadArtists(cards.filter((card) => card.type !== "Single"));
}

async function loadSlice(slice: MusicSlice): Promise<AlbumCard[]> {
	const cached = memory.get(slice);
	if (cached) return cached;
	const pending = loading.get(slice);
	if (pending) return pending;
	const run = cachedRead(
		await cacheRedis(),
		`sense:music:catalogue:v4:${slice}`,
		CATALOGUE_TTL_SEC,
		() => buildSlice(slice),
	)
		.then((cards) => {
			if (cards.length > 0) memory.set(slice, cards);
			return cards;
		})
		.finally(() => loading.delete(slice));
	loading.set(slice, run);
	return run;
}

/** Albums on the popular walls with exactly this genre. */
export async function readTaggedAlbums(genre: string): Promise<AlbumCard[]> {
	const wanted = genre.toLowerCase();
	const walls = await Promise.all([loadSlice("popular"), loadSlice("alltime")]);
	return walls.flat().filter((card) => card.genres.includes(wanted));
}

export async function readMusicCatalogue(input: {
	slice: MusicSlice;
	genre: MusicGenreFamily | null;
	offset: number;
	limit: number;
}): Promise<{ albums: AlbumCard[]; hasMore: boolean; nextOffset: number }> {
	const all = await loadSlice(input.slice);
	const { genre } = input;
	const matching = genre
		? all.filter((card) => isInGenreFamily(card.genres, genre))
		: all;
	const end = input.offset + input.limit;
	return {
		albums: matching.slice(input.offset, end),
		hasMore: end < matching.length,
		nextOffset: end,
	};
}
