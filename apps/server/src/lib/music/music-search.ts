import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { isAppleId } from "./music-apple-releases";
import {
	type AppleSong,
	appleAlbums,
	appleSongs,
	readAppleSearch,
} from "./music-apple-search";
import { dressArtists } from "./music-artist-cards";
import {
	type AlbumCard,
	type ArtistCard,
	artistCreditName,
	coverUrlFromAlbum,
	coverUrlFromArchive,
	isMbid,
	luceneEscape,
	type MbArtistCredit,
	mapArtistCredit,
	normalizeTitle,
	type SongCard,
	topGenres,
} from "./music-map";
import {
	holdsWords,
	isSameSong,
	keepMatching,
	luceneWords,
	plainText,
	searchWords,
	versionOf,
	withoutGuests,
} from "./music-names";
import {
	type AlbumRow,
	fetchSongMetadata,
	searchStoredAlbums,
	searchStoredSongs,
} from "./music-repository";
import {
	fetchAlbumMetadata,
	fetchListenCounts,
	fetchPopularity,
	musicBrainz,
	requestJson,
} from "./music-sources";

export const MUSIC_SEARCH_KINDS = ["albums", "songs", "artists"] as const;
export type MusicSearchKind = (typeof MUSIC_SEARCH_KINDS)[number];

/** "first" answers fast; "whole" adds what the slow source has. */
export type MusicSearchStage = "first" | "whole";

export type MusicSearchResults = {
	albums: AlbumCard[];
	songs: SongCard[];
	artists: ArtistCard[];
};

const NOTHING: MusicSearchResults = { albums: [], songs: [], artists: [] };
const RESULT_LIMIT = 100;
const ARTIST_LIMIT = 24;
const FETCH_LIMIT = "50";
const WHOLE_LIMIT = "100";
/** One request to ListenBrainz takes this many songs. */
const MATCH_LIMIT = 100;
const STORED_LIMIT = 50;
const SEARCH_TTL_SEC = 24 * 60 * 60;
const memory = new BoundedTtlCache<MusicSearchResults>(10 * 60_000, 300);

export function parseMusicSearchKind(raw: unknown): MusicSearchKind {
	return MUSIC_SEARCH_KINDS.find((kind) => kind === raw) ?? "albums";
}

/** Text match first, then how much people actually play it. */
export function searchRank(
	textScore: number,
	listens: number | undefined,
): number {
	return textScore + 12 * Math.log10((listens ?? 0) + 1);
}

export function albumCardFromRow(row: AlbumRow): AlbumCard {
	return {
		id: row.mbid,
		title: row.title,
		artistName: row.artistName,
		artistId: row.artistMbid,
		coverUrl: row.coverUrl,
		releaseDate: row.releaseDate,
		type: row.primaryType,
		genres: row.genres,
		listenCount: row.listenCount,
	};
}

type MbGroupHit = {
	id?: string;
	score?: number;
	title?: string;
	"first-release-date"?: string;
	"primary-type"?: string;
	"artist-credit"?: MbArtistCredit[];
};

export async function findAlbums(
	lucene: string,
	limit = FETCH_LIMIT,
): Promise<AlbumCard[]> {
	const answer = await musicBrainz<{ "release-groups"?: MbGroupHit[] }>(
		"release-group",
		{ query: lucene, limit },
	);
	const hits = (answer?.["release-groups"] ?? []).filter(
		(hit) => isMbid(hit.id) && hit.title,
	);
	const ids = hits.map((hit) => String(hit.id));
	const [counts, metadata] = await Promise.all([
		fetchListenCounts("release-group", ids),
		ids.length > 0
			? fetchAlbumMetadata(ids).catch(() => new Map())
			: Promise.resolve(new Map()),
	]);
	return hits
		.map((hit) => {
			const id = String(hit.id);
			const credit = mapArtistCredit(hit["artist-credit"]);
			const extra = metadata.get(id);
			const card: AlbumCard = {
				id,
				title: hit.title ?? "",
				artistName: artistCreditName(credit) || "Unknown artist",
				artistId: credit[0]?.mbid ?? null,
				coverUrl: extra
					? coverUrlFromArchive(
							extra.release_group?.caa_release_mbid,
							extra.release_group?.caa_id,
						)
					: coverUrlFromAlbum(id),
				releaseDate: hit["first-release-date"] || null,
				type: hit["primary-type"] ?? null,
				genres: topGenres(extra?.tag?.release_group, { genresOnly: true }),
				listenCount: counts.get(id) ?? null,
			};
			return { card, rank: searchRank(hit.score ?? 0, counts.get(id)) };
		})
		.sort((a, b) => b.rank - a.rank)
		.map((entry) => entry.card);
}

/** Shown but never kept: a source was busy, so the next search asks again. */
class PartialResults extends Error {
	constructor(readonly results: Partial<MusicSearchResults>) {
		super("a source answered only part of a search");
	}
}

/** The first results don't wait longer than this for one source. */
const SOURCE_WAIT_MS = 2_500;
/** Nor for what only improves them: known ids, and how much each is played. */
const DETAIL_WAIT_MS = 1_200;

function inTime<T>(source: Promise<T>, waitMs: number): Promise<T> {
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("source is slow")), waitMs);
	});
	return Promise.race([source, late]).finally(() => clearTimeout(timer));
}

/**
 * Reads sources side by side. One that fails or is slow leaves its part empty; a
 * slow one goes on and is remembered, so the whole search has it.
 */
function sources() {
	const failures: unknown[] = [];
	return {
		failures,
		read: async <T>(
			source: Promise<T>,
			fallback: T,
			waitMs = SOURCE_WAIT_MS,
		): Promise<T> => {
			try {
				return await inTime(source, waitMs);
			} catch (error) {
				console.warn("[music] a search source failed", error);
				failures.push(error);
				return fallback;
			}
		},
	};
}

type Card = {
	id: string;
	title: string;
	artistName: string;
	artistId: string | null;
	coverUrl: string | null;
	isExplicit?: boolean;
};

const cardKey = ({ title, artistName }: Card) =>
	[
		versionOf(title),
		normalizeTitle(title) || plainText(title) || title,
		normalizeTitle(artistName) || artistName,
	].join("|");

/**
 * One card per song or album, in the order given. The same one from two sources
 * keeps its MusicBrainz id, and takes the picture from whichever has it.
 */
export function mergeCards<T extends Card>(cards: readonly T[]): T[] {
	const merged = new Map<string, T>();
	const keyOfId = new Map<string, string>();
	for (const card of cards) {
		if (!card.title) continue;
		const key = keyOfId.get(card.id) ?? cardKey(card);
		keyOfId.set(card.id, key);
		const known = merged.get(key);
		if (!known) {
			merged.set(key, card);
			continue;
		}
		const main = isAppleId(known.id) && !isAppleId(card.id) ? card : known;
		merged.set(key, {
			...main,
			artistId: known.artistId ?? card.artistId,
			coverUrl: known.coverUrl ?? card.coverUrl,
			...(known.isExplicit || card.isExplicit ? { isExplicit: true } : {}),
		});
	}
	return [...merged.values()];
}

/** What was typed in full first, then every match, by relevance and plays. */
export function rankCards<T extends Card>(
	cards: readonly T[],
	query: string,
	listens: ReadonlyMap<string, number>,
): T[] {
	const typed = searchWords(query).join(" ");
	const isExact = (card: T) =>
		searchWords(card.title).join(" ") === typed ||
		searchWords(card.artistName).join(" ") === typed ||
		searchWords(`${card.title} ${card.artistName}`).join(" ") === typed;
	return cards
		.map((card, index) => ({
			card,
			rank:
				searchRank(Math.max(0, 100 - index), listens.get(card.id)) +
				(isExact(card) ? 40 : 0),
		}))
		.sort((a, b) => b.rank - a.rank)
		.map(({ card }) => card);
}

const listensOf = (
	kind: "recording" | "release-group",
	cards: readonly Card[],
) =>
	fetchListenCounts(
		kind,
		cards.map(({ id }) => id).filter((id) => isMbid(id)),
	);

type NamedRecording = {
	index?: number;
	recording_mbid?: string | null;
	recording_name?: string | null;
	artist_credit_name?: string | null;
	artist_mbids?: string[];
};

/** Gives Apple's songs the ids they have in MusicBrainz, where they have one. */
async function matchSongs<T extends SongCard>(
	songs: readonly T[],
): Promise<T[]> {
	const asked = songs.slice(0, MATCH_LIMIT);
	if (asked.length === 0) return [];
	const rows = (await requestJson(
		"https://labs.api.listenbrainz.org/acr-lookup/json",
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(
				asked.map(({ title, artistName }) => ({
					artist_credit_name: artistName,
					recording_name: withoutGuests(title),
				})),
			),
		},
	)) as NamedRecording[];
	const byIndex = new Map(rows.map((row) => [row.index, row]));
	return songs.map((song, index) => {
		const row = byIndex.get(index);
		if (!row || !isMbid(row.recording_mbid)) return song;
		const found = {
			title: row.recording_name ?? "",
			artistName: row.artist_credit_name ?? "",
		};
		if (!isSameSong(song, found)) return song;
		return {
			...song,
			id: row.recording_mbid,
			artistId: row.artist_mbids?.[0] ?? null,
		};
	});
}

/** The first results: everything that answers in about a second. */
async function firstSongs(query: string): Promise<SongCard[]> {
	const { read, failures } = sources();
	const [apple, listed, stored] = await Promise.all([
		read(
			readAppleSearch(query).then(async (rows) => {
				const songs = appleSongs(rows);
				return read(matchSongs(songs), songs, DETAIL_WAIT_MS);
			}),
			[],
		),
		read(searchSongs(query), []),
		read(searchStoredSongs(query, STORED_LIMIT), []),
	]);
	const cards = keepMatching(
		mergeCards<SongCard>([
			...apple.map(({ albumArtist: _artist, ...song }) => song),
			...listed,
			...stored,
		]),
		query,
		(song) => [song.title, song.artistName, song.albumTitle],
	);
	const songs = rankCards(
		cards,
		query,
		await read(
			listensOf("recording", cards),
			new Map<string, number>(),
			DETAIL_WAIT_MS,
		),
	).slice(0, RESULT_LIMIT);
	if (failures.length > 0) throw new PartialResults({ songs });
	return songs;
}

/** Apple's albums under their MusicBrainz ids, found through their songs. */
async function matchAlbums(
	albums: readonly AlbumCard[],
	songs: readonly AppleSong[],
): Promise<AlbumCard[]> {
	const matched = await matchSongs(songs);
	const metadata = await fetchSongMetadata(
		[...new Set(matched.map(({ id }) => id).filter((id) => isMbid(id)))].slice(
			0,
			50,
		),
	);
	const ids = new Map<string, string>();
	for (const { id, albumId, albumTitle, albumArtist } of matched) {
		const release = metadata.get(id)?.release;
		if (!albumId || !albumTitle || !isMbid(release?.release_group_mbid)) {
			continue;
		}
		const isSame = isSameSong(
			{ title: albumTitle, artistName: albumArtist },
			{ title: release.name ?? "", artistName: albumArtist },
		);
		if (isSame) ids.set(albumId, release.release_group_mbid);
	}
	return albums.map((card) => ({ ...card, id: ids.get(card.id) ?? card.id }));
}

async function firstAlbums(query: string): Promise<AlbumCard[]> {
	const { read, failures } = sources();
	const words = searchWords(query);
	const [apple, listed, stored] = await Promise.all([
		read(
			readAppleSearch(query).then((rows) => {
				const albums = appleAlbums(rows, words);
				return read(
					matchAlbums(albums, appleSongs(rows)),
					albums,
					DETAIL_WAIT_MS,
				);
			}),
			[],
		),
		read(searchSongs(query).then(albumsFromSongs), []),
		read(searchStoredAlbums(query, STORED_LIMIT), []),
	]);
	const cards = keepMatching(
		mergeCards([...stored.map(albumCardFromRow), ...apple, ...listed]),
		query,
		(card) => [card.title, card.artistName],
	);
	const albums = rankCards(
		cards,
		query,
		await read(
			listensOf("release-group", cards),
			new Map<string, number>(),
			DETAIL_WAIT_MS,
		),
	).slice(0, RESULT_LIMIT);
	if (failures.length > 0) throw new PartialResults({ albums });
	return albums;
}

/** The albums a song search leads to. Its source works while MusicBrainz is busy. */
export function albumsFromSongs(songs: readonly SongCard[]): AlbumCard[] {
	const cards = songs.flatMap((song): AlbumCard[] =>
		song.albumId && song.albumTitle
			? [
					{
						id: song.albumId,
						title: song.albumTitle,
						artistName: withoutGuests(song.artistName),
						artistId: song.artistId,
						coverUrl: song.coverUrl,
						releaseDate: null,
						type: null,
						genres: [],
						listenCount: null,
					},
				]
			: [],
	);
	return [...new Map(cards.map((card) => [card.id, card])).values()];
}

type LabsRecording = {
	recording_mbid?: string;
	recording_name?: string;
	release_name?: string;
	artist_credit_name?: string;
};

const listedSongs = new BoundedTtlCache<SongCard[]>(10 * 60_000, 300);

/** ListenBrainz's song search: quick, and never more than ten songs. */
async function searchSongs(query: string): Promise<SongCard[]> {
	const known = listedSongs.get(query);
	if (known) return known;
	const songs = await readListedSongs(query);
	listedSongs.set(query, songs);
	return songs;
}

async function readListedSongs(query: string): Promise<SongCard[]> {
	const url = `https://labs.api.listenbrainz.org/recording-search/json?${new URLSearchParams({ query })}`;
	const rows = ((await requestJson(url)) as LabsRecording[]).filter((row) =>
		isMbid(row.recording_mbid),
	);
	const ids = [...new Set(rows.map((row) => String(row.recording_mbid)))].slice(
		0,
		50,
	);
	const metadata = await fetchSongMetadata(ids);
	const albumIds = [
		...new Set(
			[...metadata.values()].flatMap((entry) =>
				isMbid(entry.release?.release_group_mbid)
					? [entry.release.release_group_mbid]
					: [],
			),
		),
	];
	const albums =
		albumIds.length > 0
			? await fetchAlbumMetadata(albumIds).catch(() => new Map())
			: new Map();
	return mergeCards(
		rows.map((row): SongCard => {
			const id = String(row.recording_mbid);
			const extra = metadata.get(id);
			const albumId = extra?.release?.release_group_mbid ?? null;
			const cover = albumId ? albums.get(albumId)?.release_group : null;
			return {
				id,
				title: row.recording_name ?? extra?.recording?.name ?? "",
				artistName: row.artist_credit_name ?? extra?.artist?.name ?? "",
				artistId: extra?.artist?.artists?.[0]?.artist_mbid ?? null,
				albumId,
				albumTitle: cover?.name ?? row.release_name ?? null,
				coverUrl: coverUrlFromArchive(cover?.caa_release_mbid, cover?.caa_id),
				lengthMs: extra?.recording?.length ?? null,
			};
		}),
	);
}

type MbRecordingHit = {
	id?: string;
	score?: number;
	title?: string;
	length?: number | null;
	video?: boolean | null;
	"artist-credit"?: MbArtistCredit[];
	releases?: {
		title?: string;
		status?: string;
		"release-group"?: {
			id?: string;
			"primary-type"?: string;
			"secondary-types"?: string[];
		};
	}[];
};

/** MusicBrainz knows other names too: "gone" also finds 行つてしまつた. */
async function moreSongs(query: string): Promise<SongCard[]> {
	const answer = await musicBrainz<{ recordings?: MbRecordingHit[] }>(
		"recording",
		{ query: luceneWords(query), limit: WHOLE_LIMIT },
	);
	const cards = (answer?.recordings ?? []).flatMap((hit): SongCard[] => {
		if (!isMbid(hit.id) || !hit.title || hit.video) return [];
		const credit = mapArtistCredit(hit["artist-credit"]);
		const official = (hit.releases ?? []).filter(
			({ status }) => status !== "Bootleg",
		);
		const release =
			official.find(
				(entry) => !entry["release-group"]?.["secondary-types"]?.length,
			) ?? official[0];
		// Only bootlegs carry it: a fan's recording, not a release.
		if (hit.releases?.length && !release) return [];
		const albumId = release?.["release-group"]?.id;
		return [
			{
				id: hit.id,
				title: hit.title,
				artistName: artistCreditName(credit) || "Unknown artist",
				artistId: credit[0]?.mbid ?? null,
				albumId: isMbid(albumId) ? albumId : null,
				albumTitle: release?.title ?? null,
				coverUrl: isMbid(albumId) ? coverUrlFromAlbum(albumId) : null,
				lengthMs: hit.length ?? null,
			},
		];
	});
	const songs = mergeCards(cards);
	return rankCards(songs, query, await listensOf("recording", songs));
}

const moreAlbums = (query: string): Promise<AlbumCard[]> =>
	findAlbums(luceneWords(query), WHOLE_LIMIT);

async function firstArtists(query: string): Promise<ArtistCard[]> {
	const { songs } = await searchMusic(query, "songs", "first");
	const found = artistsFromSongs(songs, query);
	const listeners = await listenersOf(found);
	const { artists, isWhole } = await dressArtists(
		rankArtists(found, query, listeners).slice(0, ARTIST_LIMIT),
	);
	if (!isWhole) throw new PartialResults({ artists });
	return artists;
}

/** Artists the first results don't have yet. */
async function moreArtists(
	query: string,
	known: readonly ArtistCard[],
): Promise<{ artists: ArtistCard[]; isWhole: boolean }> {
	const ids = new Set(known.map(({ id }) => id));
	return dressArtists(
		(await findArtists(query)).filter(({ id }) => !ids.has(id)),
	);
}

/** The artists a song search leads to, when their name is what was typed. */
export function artistsFromSongs(
	songs: readonly SongCard[],
	query: string,
): ArtistCard[] {
	const found = new Map<string, ArtistCard>();
	for (const { artistId, artistName } of songs) {
		if (!artistId || !nameHolds(artistName, query)) continue;
		const known = found.get(artistId);
		// A song with guests credits them too, so the shortest credit is the name.
		if (known && known.name.length <= artistName.length) continue;
		found.set(artistId, {
			id: artistId,
			name: artistName,
			disambiguation: null,
		});
	}
	return [...found.values()];
}

function nameHolds(name: string, query: string): boolean {
	const plain = normalizeTitle(name);
	return normalizeTitle(query)
		.split(" ")
		.every((word) => plain.includes(word));
}

async function findArtists(query: string): Promise<ArtistCard[]> {
	const answer = await musicBrainz<{
		artists?: {
			id?: string;
			name?: string;
			disambiguation?: string;
			aliases?: { name?: string }[];
		}[];
	}>("artist", { query: luceneEscape(query), limit: String(ARTIST_LIMIT) });
	const found = (answer?.artists ?? []).flatMap((artist) =>
		isMbid(artist.id) && artist.name
			? [
					{
						id: artist.id,
						name: artist.name,
						disambiguation: artist.disambiguation || null,
						...(nameHolds(artist.name, query)
							? {}
							: {
									alias: artist.aliases?.find(({ name }) =>
										nameHolds(name ?? "", query),
									)?.name,
								}),
					},
				]
			: [],
	);
	return rankArtists(found, query, await listenersOf(found));
}

async function listenersOf(
	artists: readonly ArtistCard[],
): Promise<Map<string, number>> {
	const popularity = await fetchPopularity(
		"artist",
		artists.map(({ id }) => id),
	);
	return new Map([...popularity].map(([id, { listeners }]) => [id, listeners]));
}

/**
 * Dozens of artists share a name. The best known one with exactly the typed name
 * leads, then names that hold every typed word, each by how many people listen.
 */
export function rankArtists(
	artists: readonly ArtistCard[],
	query: string,
	listeners: ReadonlyMap<string, number>,
): ArtistCard[] {
	const exact = normalizeTitle(query);
	const holdsQuery = (artist: ArtistCard) =>
		artist.alias || nameHolds(artist.name, query) ? 1 : 0;
	const ranked = [...artists].sort(
		(a, b) =>
			holdsQuery(b) - holdsQuery(a) ||
			(listeners.get(b.id) ?? 0) - (listeners.get(a.id) ?? 0),
	);
	const namesake = ranked.find(
		(artist) => normalizeTitle(artist.name) === exact,
	);
	return namesake
		? [namesake, ...ranked.filter((artist) => artist !== namesake)]
		: ranked;
}

const FEW = 10;

/**
 * MusicBrainz also matches other names and notes. That is welcome when little
 * was found (行つてしまつた for "gone"), and noise when there is plenty.
 */
function trusted<T extends SongCard | AlbumCard>(
	cards: readonly T[],
	first: readonly T[],
	query: string,
): T[] {
	const words = searchWords(query);
	const holding = cards.filter((card) =>
		holdsWords(
			words,
			card.title,
			card.artistName,
			"albumTitle" in card ? card.albumTitle : null,
		),
	);
	return holding.length + first.length === 0 && cards.length <= FEW
		? [...cards]
		: holding;
}

async function firstResults(
	query: string,
	kind: MusicSearchKind,
): Promise<MusicSearchResults> {
	if (kind === "songs") return { ...NOTHING, songs: await firstSongs(query) };
	if (kind === "artists") {
		return { ...NOTHING, artists: await firstArtists(query) };
	}
	return { ...NOTHING, albums: await firstAlbums(query) };
}

/**
 * The first results in the same order, and below them what only MusicBrainz
 * has. It allows one request a second and is often busy.
 */
async function wholeResults(
	query: string,
	kind: MusicSearchKind,
): Promise<MusicSearchResults> {
	const first = await searchMusic(query, kind, "first");
	try {
		if (kind === "artists") {
			const { artists, isWhole } = await moreArtists(query, first.artists);
			const all = [...first.artists, ...artists].slice(0, ARTIST_LIMIT);
			if (!isWhole) throw new PartialResults({ artists: all });
			return { ...NOTHING, artists: all };
		}
		if (kind === "songs") {
			const songs = mergeCards([
				...first.songs,
				...trusted(await moreSongs(query), first.songs, query),
			]);
			return { ...NOTHING, songs: songs.slice(0, RESULT_LIMIT) };
		}
		const albums = mergeCards([
			...first.albums,
			...trusted(await moreAlbums(query), first.albums, query),
		]);
		return { ...NOTHING, albums: albums.slice(0, RESULT_LIMIT) };
	} catch (error) {
		if (error instanceof PartialResults) throw error;
		// "Nothing found" would be a guess while a source is away.
		if (first[kind].length === 0) throw error;
		console.warn("[music] only the first results", error);
		throw new PartialResults(first);
	}
}

export async function searchMusic(
	rawQuery: string,
	kind: MusicSearchKind,
	stage: MusicSearchStage = "whole",
): Promise<MusicSearchResults> {
	const query = rawQuery
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase()
		.slice(0, 100);
	if (query.length < 2 || searchWords(query).length === 0) return NOTHING;
	const key = `${stage}:${kind}:${query}`;
	const cached = memory.get(key);
	if (cached) return cached;
	try {
		const results = await cachedRead(
			await cacheRedis(),
			`sense:music:search:v10:${key}`,
			SEARCH_TTL_SEC,
			() =>
				stage === "first"
					? firstResults(query, kind)
					: wholeResults(query, kind),
		);
		memory.set(key, results);
		return results;
	} catch (error) {
		if (error instanceof PartialResults) {
			return { ...NOTHING, ...error.results };
		}
		throw error;
	}
}
