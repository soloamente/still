import {
	album,
	db,
	musicLibraryAlbum,
	musicLibrarySong,
	musicLog,
	musicSaved,
	song,
} from "@still/db";
import { and, desc, eq, isNull, ne, or } from "drizzle-orm";
import { loadArtistDetail } from "./music-artist";
import { readMusicCatalogue } from "./music-catalogue";
import { type AlbumCard, normalizeTitle } from "./music-map";
import {
	type AlbumPick,
	favoriteArtistIds,
	logWeight,
	pickAlbums,
	readTaste,
	type TasteSignal,
} from "./music-taste";

const SIGNALS_MAX = 1_000;
/** Fewer than this says too little about someone. */
const MIN_LIKED = 2;
const SAVED_WEIGHT = 0.75;
const LIBRARY_ALBUM_WEIGHT = 0.3;
const FAVORITE_SONG_WEIGHT = 0.75;
const POOL_PER_SLICE = 600;
const ARTISTS_READ = 4;
/** An artist's albums come from a slow catalogue. Late ones are there next time. */
const ARTISTS_WAIT_MS = 800;

const albumKey = (item: { title: string; artistName: string }) =>
	`${normalizeTitle(item.artistName)}|${normalizeTitle(item.title)}`;

/**
 * Everything a person said about music. Spotify's rules don't let its data be
 * used for suggestions, so its library stays out.
 */
async function readSignals(userId: string) {
	const [logs, saved, libraryAlbums, favorites] = await Promise.all([
		db
			.select({
				albumId: musicLog.albumMbid,
				songId: musicLog.songMbid,
				rating: musicLog.rating,
				liked: musicLog.liked,
				status: musicLog.status,
				songArtist: song.artistName,
				songArtistId: song.artistMbid,
				title: album.title,
				artistName: album.artistName,
				artistId: album.artistMbid,
				genres: album.genres,
			})
			.from(musicLog)
			.leftJoin(song, eq(musicLog.songMbid, song.mbid))
			// A song brings the genres of its album.
			.leftJoin(
				album,
				or(
					eq(musicLog.albumMbid, album.mbid),
					and(isNull(musicLog.albumMbid), eq(song.albumMbid, album.mbid)),
				),
			)
			.where(eq(musicLog.userId, userId))
			.orderBy(desc(musicLog.updatedAt))
			.limit(SIGNALS_MAX),
		db
			.select({
				albumId: album.mbid,
				artistName: album.artistName,
				artistId: album.artistMbid,
				genres: album.genres,
			})
			.from(musicSaved)
			.innerJoin(album, eq(musicSaved.albumMbid, album.mbid))
			.where(eq(musicSaved.userId, userId))
			.limit(SIGNALS_MAX),
		db
			.select({
				title: musicLibraryAlbum.title,
				artistName: musicLibraryAlbum.artistName,
			})
			.from(musicLibraryAlbum)
			.where(
				and(
					eq(musicLibraryAlbum.userId, userId),
					ne(musicLibraryAlbum.provider, "spotify"),
				),
			)
			.limit(SIGNALS_MAX),
		db
			.select({ artistName: musicLibrarySong.artistName })
			.from(musicLibrarySong)
			.where(
				and(
					eq(musicLibrarySong.userId, userId),
					ne(musicLibrarySong.provider, "spotify"),
					eq(musicLibrarySong.isFavorite, true),
				),
			)
			.limit(SIGNALS_MAX),
	]);
	const fromLogs = logs.flatMap((log): TasteSignal[] => {
		const artistName = log.songArtist ?? log.artistName;
		const weight = logWeight({ ...log, isSong: log.songId !== null });
		return artistName && weight !== 0
			? [
					{
						artistName,
						artistId: log.songArtist ? log.songArtistId : log.artistId,
						genres: log.genres ?? [],
						weight,
					},
				]
			: [];
	});
	const named = (artistName: string, weight: number): TasteSignal => ({
		artistName,
		artistId: null,
		genres: [],
		weight,
	});
	return {
		signals: [
			...fromLogs,
			...saved.map((row) => ({ ...row, weight: SAVED_WEIGHT })),
			...libraryAlbums.map((row) =>
				named(row.artistName, LIBRARY_ALBUM_WEIGHT),
			),
			...favorites.map((row) => named(row.artistName, FAVORITE_SONG_WEIGHT)),
		],
		knownIds: new Set([
			...logs.flatMap((log) => log.albumId ?? []),
			...saved.map((row) => row.albumId),
		]),
		knownNames: new Set([
			...libraryAlbums.map(albumKey),
			// The same record can be in the catalogue twice, as a new edition.
			...logs.flatMap((log) =>
				log.albumId && log.title && log.artistName
					? [albumKey({ title: log.title, artistName: log.artistName })]
					: [],
			),
		]),
	};
}

/** More from the artists someone likes most, as far as it arrives in time. */
async function readArtistAlbums(ids: readonly string[]): Promise<AlbumCard[]> {
	const found: AlbumCard[] = [];
	const reads = ids.map(async (id) => {
		const artist = await loadArtistDetail(id);
		if (!artist) return;
		// Older albums often have no genres of their own.
		found.push(
			...[...artist.albums, ...artist.eps].map((card) => ({
				...card,
				genres: card.genres.length > 0 ? card.genres : artist.genres,
			})),
		);
	});
	const all = Promise.allSettled(reads).then((results) => {
		for (const result of results) {
			if (result.status === "rejected") {
				console.warn("[music] favorite artist unavailable", result.reason);
			}
		}
	});
	await Promise.race([
		all,
		new Promise((resolve) => setTimeout(resolve, ARTISTS_WAIT_MS)),
	]);
	return [...found];
}

/** Albums for one person, topped up with popular ones. Signed out: only those. */
export async function readMusicForYou(
	userId: string | null,
	limit: number,
	now = new Date(),
): Promise<{ albums: AlbumPick[]; isPersonal: boolean }> {
	const read = (slice: "popular" | "alltime" | "new", max = POOL_PER_SLICE) =>
		readMusicCatalogue({ slice, genre: null, offset: 0, limit: max });
	const popular = read("popular");
	const known = userId ? await readSignals(userId) : null;
	const isKnown = (card: AlbumCard) =>
		known !== null &&
		(known.knownIds.has(card.id) || known.knownNames.has(albumKey(card)));

	const plain = (await popular).albums
		.filter((card) => !isKnown(card))
		.map((card): AlbumPick => ({ ...card, reason: null }));
	const liked = known?.signals.filter(({ weight }) => weight > 0).length ?? 0;
	if (!known || liked < MIN_LIKED) {
		return { albums: plain.slice(0, limit), isPersonal: false };
	}

	const others = await Promise.allSettled([read("alltime"), read("new")]);
	const catalogue = [
		...(await popular).albums,
		...others.flatMap((result) =>
			result.status === "fulfilled" ? result.value.albums : [],
		),
	];
	const taste = readTaste(known.signals, catalogue);
	const fromArtists = await readArtistAlbums(
		favoriteArtistIds(taste, ARTISTS_READ),
	);
	const picks = pickAlbums({
		pool: [...fromArtists, ...catalogue],
		taste,
		isKnown,
		seed: `${userId}:${now.toISOString().slice(0, 10)}`,
		limit,
	});
	const ids = new Set(picks.map(({ id }) => id));
	return {
		albums: [...picks, ...plain.filter(({ id }) => !ids.has(id))].slice(
			0,
			limit,
		),
		isPersonal: picks.length > 0,
	};
}
