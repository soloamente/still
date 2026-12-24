import { album, albumTrack, db, type MusicArtistCredit, song } from "@still/db";
import {
	type AnyColumn,
	and,
	asc,
	eq,
	inArray,
	isNotNull,
	sql,
} from "drizzle-orm";
import {
	appleRowsOf,
	isAppleId,
	readAppleAlbum,
	readAppleTracks,
} from "./music-apple-releases";
import {
	artistCreditName,
	coverUrlFromAlbum,
	coverUrlFromArchive,
	isMbid,
	isSameAlbum,
	type MbArtistCredit,
	type MbRelease,
	mapArtistCredit,
	mapReleaseTracks,
	normalizeTitle,
	releaseYear,
	streamingLinks,
	topGenres,
} from "./music-map";
import { isSameSong, searchWords, versionOf } from "./music-names";
import {
	fetchAlbumMetadata,
	fetchListenCounts,
	type LbAlbumMetadata,
	listenBrainz,
	musicBrainz,
} from "./music-sources";

export type AlbumRow = typeof album.$inferSelect;
export type SongRow = typeof song.$inferSelect;
export type AlbumTrackRow = {
	disc: number;
	position: number;
	songId: string;
	title: string;
	lengthMs: number | null;
	artistName: string;
};

const DETAIL_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Upcoming and brand new albums change often. */
const FRESH_DETAIL_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FRESH_ALBUM_MS = 30 * 24 * 60 * 60 * 1000;

type MbReleaseGroup = {
	id?: string;
	title?: string;
	"first-release-date"?: string;
	"primary-type"?: string | null;
	"secondary-types"?: string[];
	"artist-credit"?: MbArtistCredit[];
	genres?: { name?: string; count?: number }[];
};

function mapLbAlbum(id: string, found: LbAlbumMetadata | undefined) {
	const group = found?.release_group;
	if (!group?.name) return null;
	const artists: MusicArtistCredit[] = (found?.artist?.artists ?? []).flatMap(
		(entry) =>
			isMbid(entry.artist_mbid) && entry.name
				? [
						{
							mbid: entry.artist_mbid,
							name: entry.name,
							join: entry.join_phrase ?? "",
						},
					]
				: [],
	);
	const own = topGenres(found?.tag?.release_group, { genresOnly: true });
	return {
		mbid: id,
		title: group.name,
		artistName:
			found?.artist?.name ?? (artistCreditName(artists) || "Unknown artist"),
		artistMbid: artists[0]?.mbid ?? null,
		artists,
		releaseDate: group.date || null,
		year: releaseYear(group.date),
		primaryType: group.type ?? null,
		coverUrl: coverUrlFromArchive(group.caa_release_mbid, group.caa_id),
		releaseMbid: group.caa_release_mbid ?? null,
		genres:
			own.length > 0
				? own
				: topGenres(found?.tag?.artist, { genresOnly: true }),
	};
}

async function readAlbumBasics(id: string) {
	if (isAppleId(id)) return readAppleAlbum(id);
	try {
		const mapped = mapLbAlbum(id, (await fetchAlbumMetadata([id])).get(id));
		if (mapped) return mapped;
	} catch (error) {
		console.warn("[music] ListenBrainz album lookup failed", error);
	}
	const group = await musicBrainz<MbReleaseGroup>(`release-group/${id}`, {
		inc: "artist-credits+genres",
	});
	if (!group?.title) return null;
	const artists = mapArtistCredit(group["artist-credit"]);
	return {
		mbid: id,
		title: group.title,
		artistName: artistCreditName(artists) || "Unknown artist",
		artistMbid: artists[0]?.mbid ?? null,
		artists,
		releaseDate: group["first-release-date"] || null,
		year: releaseYear(group["first-release-date"]),
		primaryType: group["primary-type"] ?? null,
		secondaryTypes: group["secondary-types"] ?? [],
		coverUrl: coverUrlFromAlbum(id),
		releaseMbid: null,
		genres: topGenres(group.genres),
	};
}

async function selectAlbum(id: string): Promise<AlbumRow | null> {
	const [row] = await db
		.select()
		.from(album)
		.where(eq(album.mbid, id))
		.limit(1);
	return row ?? null;
}

/** Stores the album if Sense doesn't have it. Null when it doesn't exist. */
const TWIN_WAIT_MS = 2_500;

/**
 * The same album under its MusicBrainz id, so that nobody's log ends up on a
 * second copy. MusicBrainz is often busy; past the wait, Apple's stands.
 */
async function findTwin(basics: {
	title: string;
	artistName: string;
}): Promise<AlbumRow | null> {
	const title = normalizeTitle(basics.title);
	const artist = normalizeTitle(basics.artistName);
	if (!title || !artist) return null;
	const search = musicBrainz<{ "release-groups"?: MbReleaseGroup[] }>(
		"release-group",
		{ query: `releasegroup:"${title}" AND artist:"${artist}"`, limit: "10" },
	).catch((error: unknown) => {
		console.warn("[music] looking for the same album failed", error);
		return null;
	});
	const answer = await Promise.race([
		search,
		new Promise<null>((resolve) =>
			setTimeout(() => resolve(null), TWIN_WAIT_MS),
		),
	]);
	const twin = answer?.["release-groups"]?.find(
		(group) =>
			isMbid(group.id) &&
			versionOf(group.title ?? "") === versionOf(basics.title) &&
			isSameAlbum(basics, {
				title: group.title ?? "",
				artistName: artistCreditName(mapArtistCredit(group["artist-credit"])),
			}),
	);
	return twin?.id ? ensureAlbum(twin.id) : null;
}

/** The row's own id can differ from the one asked for: see `findTwin`. */
export async function ensureAlbum(id: string): Promise<AlbumRow | null> {
	const existing = await selectAlbum(id);
	if (existing) return existing;
	const [basics, counts] = await Promise.all([
		readAlbumBasics(id),
		isAppleId(id)
			? new Map<string, number>()
			: fetchListenCounts("release-group", [id]),
	]);
	if (!basics) return null;
	if (isAppleId(id)) {
		const twin = await findTwin(basics);
		if (twin) return twin;
	}
	await db
		.insert(album)
		.values({ ...basics, listenCount: counts.get(id) ?? null })
		.onConflictDoNothing();
	return selectAlbum(id);
}

export function isAlbumDetailStale(
	row: Pick<AlbumRow, "detailSyncedAt" | "releaseDate">,
	now = Date.now(),
): boolean {
	if (!row.detailSyncedAt) return true;
	const released = Date.parse(row.releaseDate ?? "");
	const isFresh = Number.isFinite(released) && released > now - FRESH_ALBUM_MS;
	const maxAge = isFresh ? FRESH_DETAIL_MAX_AGE_MS : DETAIL_MAX_AGE_MS;
	return now - row.detailSyncedAt.getTime() > maxAge;
}

const RELEASE_INC =
	"recordings+artist-credits+labels+release-groups+genres+url-rels";

/** The pressing the cover comes from, or else the album's first official one. */
async function readRelease(row: AlbumRow): Promise<MbRelease | null> {
	if (row.releaseMbid) {
		const release = await musicBrainz<MbRelease>(`release/${row.releaseMbid}`, {
			inc: RELEASE_INC,
		});
		if (release) return release;
	}
	const answer = await musicBrainz<{ releases?: MbRelease[] }>("release", {
		"release-group": row.mbid,
		inc: RELEASE_INC,
		limit: "1",
	});
	return answer?.releases?.[0] ?? null;
}

type StoredTrack = AlbumTrackRow & { artistId: string | null };

async function storeTracks(
	albumId: string,
	tracks: readonly StoredTrack[],
): Promise<void> {
	if (tracks.length === 0) return;
	await db
		.insert(song)
		.values(
			[...new Map(tracks.map((track) => [track.songId, track])).values()].map(
				(track) => ({
					mbid: track.songId,
					title: track.title,
					artistName: track.artistName,
					artistMbid: track.artistId,
					albumMbid: albumId,
					lengthMs: track.lengthMs,
				}),
			),
		)
		.onConflictDoNothing();
	await db.delete(albumTrack).where(eq(albumTrack.albumMbid, albumId));
	await db
		.insert(albumTrack)
		.values(
			tracks.map((track) => ({
				albumMbid: albumId,
				disc: track.disc,
				position: track.position,
				songMbid: track.songId,
				title: track.title,
				lengthMs: track.lengthMs,
			})),
		)
		.onConflictDoNothing();
}

const totalLength = (
	tracks: readonly { lengthMs: number | null }[],
): number | null =>
	tracks.length > 0 && tracks.every(({ lengthMs }) => lengthMs != null)
		? tracks.reduce((sum, { lengthMs }) => sum + (lengthMs ?? 0), 0)
		: null;

/** Apple only: a release MusicBrainz doesn't have. */
async function syncAppleDetail(row: AlbumRow): Promise<void> {
	const basics = await readAppleAlbum(row.mbid);
	const tracks = readAppleTracks(await appleRowsOf(row.mbid));
	const artistMbid = basics?.artistMbid ?? row.artistMbid;
	await storeTracks(
		row.mbid,
		tracks.map((track) => ({
			...track,
			artistId: track.artistName === row.artistName ? artistMbid : null,
		})),
	);
	await db
		.update(album)
		.set({
			...(basics?.artistMbid ? basics : {}),
			detailSyncedAt: new Date(),
			lastSyncedAt: new Date(),
			trackCount: tracks.length || row.trackCount,
			durationMs: totalLength(tracks),
		})
		.where(eq(album.mbid, row.mbid));
}

async function syncAlbumDetail(row: AlbumRow): Promise<void> {
	if (isAppleId(row.mbid)) return syncAppleDetail(row);
	const [release, counts] = await Promise.all([
		readRelease(row),
		fetchListenCounts("release-group", [row.mbid]),
	]);
	const tracks = release ? mapReleaseTracks(release) : [];
	await storeTracks(
		row.mbid,
		tracks.map(({ artists, ...track }) => ({
			...track,
			artistName: artistCreditName(artists) || row.artistName,
			artistId: artists[0]?.mbid ?? row.artistMbid,
		})),
	);
	const group = release?.["release-group"];
	const genres = topGenres(group?.genres);
	await db
		.update(album)
		.set({
			detailSyncedAt: new Date(),
			lastSyncedAt: new Date(),
			trackCount: tracks.length || row.trackCount,
			durationMs: totalLength(tracks),
			label:
				release?.["label-info"]?.find((info) => info.label?.name)?.label
					?.name ?? row.label,
			links: release ? streamingLinks(release.relations) : row.links,
			primaryType: group?.["primary-type"] ?? row.primaryType,
			secondaryTypes: group?.["secondary-types"] ?? row.secondaryTypes,
			releaseDate: group?.["first-release-date"] || row.releaseDate,
			year: releaseYear(group?.["first-release-date"]) ?? row.year,
			releaseMbid: release?.id ?? row.releaseMbid,
			genres: genres.length > 0 ? genres : row.genres,
			listenCount: counts.get(row.mbid) ?? row.listenCount,
		})
		.where(eq(album.mbid, row.mbid));
}

export async function readAlbumTracks(
	albumId: string,
): Promise<AlbumTrackRow[]> {
	return db
		.select({
			disc: albumTrack.disc,
			position: albumTrack.position,
			songId: albumTrack.songMbid,
			title: albumTrack.title,
			lengthMs: albumTrack.lengthMs,
			artistName: song.artistName,
		})
		.from(albumTrack)
		.innerJoin(song, eq(albumTrack.songMbid, song.mbid))
		.where(eq(albumTrack.albumMbid, albumId))
		.orderBy(asc(albumTrack.disc), asc(albumTrack.position));
}

const syncing = new Map<string, Promise<void>>();

/**
 * Album with its track list. When the track list can't be fetched, the album
 * still comes back, with whatever tracks were stored before.
 */
export async function loadAlbumDetail(asked: string): Promise<{
	album: AlbumRow;
	tracks: AlbumTrackRow[];
	tracksFailed: boolean;
} | null> {
	const row = await ensureAlbum(asked);
	if (!row) return null;
	const id = row.mbid;
	let failed = false;
	if (isAlbumDetailStale(row)) {
		const pending =
			syncing.get(id) ?? syncAlbumDetail(row).finally(() => syncing.delete(id));
		syncing.set(id, pending);
		try {
			await pending;
		} catch (error) {
			console.warn("[music] album detail sync failed", error);
			failed = true;
		}
	}
	const [fresh, tracks] = await Promise.all([
		selectAlbum(id),
		readAlbumTracks(id),
	]);
	return {
		album: fresh ?? row,
		tracks,
		tracksFailed: failed && tracks.length === 0,
	};
}

type LbRecordingMetadata = {
	recording?: { name?: string; length?: number | null };
	artist?: { name?: string; artists?: { artist_mbid?: string }[] };
	release?: { release_group_mbid?: string; name?: string };
};

export async function fetchSongMetadata(
	ids: readonly string[],
): Promise<Map<string, LbRecordingMetadata>> {
	if (ids.length === 0) return new Map();
	const answer = await listenBrainz<Record<string, LbRecordingMetadata>>(
		"metadata/recording/",
		{ recording_mbids: ids.join(","), inc: "artist release" },
	);
	return new Map(Object.entries(answer));
}

/** A song only Apple has, with the album it came out on. */
async function storeAppleSong(id: string): Promise<string | null> {
	const row = (await appleRowsOf(id)).find(({ kind }) => kind === "song");
	const [track] = row ? readAppleTracks([row]) : [];
	if (!track || track.songId !== id || !row?.collectionId) return null;
	const parent = await ensureAlbum(`apple-${row.collectionId}`);
	if (parent && !isAppleId(parent.mbid)) {
		const twin = (await loadAlbumDetail(parent.mbid))?.tracks.find((entry) =>
			isSameSong(track, entry),
		);
		if (twin) return twin.songId;
	}
	await db
		.insert(song)
		.values({
			mbid: id,
			title: track.title,
			artistName: track.artistName,
			artistMbid:
				parent?.artistName === track.artistName ? parent.artistMbid : null,
			albumMbid: parent?.mbid ?? null,
			lengthMs: track.lengthMs,
		})
		.onConflictDoNothing();
	return id;
}

export async function ensureSong(id: string): Promise<SongRow | null> {
	const select = async (mbid = id) =>
		(await db.select().from(song).where(eq(song.mbid, mbid)).limit(1))[0] ??
		null;
	const existing = await select();
	if (existing) return existing;
	if (isAppleId(id)) {
		const stored = await storeAppleSong(id);
		return stored ? select(stored) : null;
	}
	const found = (await fetchSongMetadata([id])).get(id);
	if (!found?.recording?.name) return null;
	const albumId = found.release?.release_group_mbid;
	const parent = isMbid(albumId) ? await ensureAlbum(albumId) : null;
	await db
		.insert(song)
		.values({
			mbid: id,
			title: found.recording.name,
			artistName: found.artist?.name ?? parent?.artistName ?? "Unknown artist",
			artistMbid: found.artist?.artists?.[0]?.artist_mbid ?? null,
			albumMbid: parent?.mbid ?? null,
			lengthMs: found.recording.length ?? null,
		})
		.onConflictDoNothing();
	return select();
}

/** The cover of each artist's most played album here. */
export async function storedCoversOf(
	artistIds: readonly string[],
): Promise<Map<string, string>> {
	const rows = await db
		.selectDistinctOn([album.artistMbid], {
			artistId: album.artistMbid,
			coverUrl: album.coverUrl,
		})
		.from(album)
		.where(
			and(inArray(album.artistMbid, [...artistIds]), isNotNull(album.coverUrl)),
		)
		.orderBy(album.artistMbid, sql`${album.listenCount} DESC NULLS LAST`);
	return new Map(
		rows.flatMap(({ artistId, coverUrl }) =>
			artistId && coverUrl ? [[artistId, coverUrl] as const] : [],
		),
	);
}

/** Albums already stored in Sense whose title matches, for instant search. */
export async function searchStoredAlbums(query: string, limit: number) {
	return db
		.select()
		.from(album)
		.where(holdsTyped(query, album.title, album.artistName))
		.orderBy(sql`${album.listenCount} DESC NULLS LAST`)
		.limit(limit);
}

/** Songs already stored in Sense, with the album they are on. */
export async function searchStoredSongs(query: string, limit: number) {
	return db
		.select({
			id: song.mbid,
			title: song.title,
			artistName: song.artistName,
			artistId: song.artistMbid,
			albumId: song.albumMbid,
			albumTitle: album.title,
			coverUrl: album.coverUrl,
			lengthMs: song.lengthMs,
		})
		.from(song)
		.leftJoin(album, eq(song.albumMbid, album.mbid))
		.where(holdsTyped(query, song.title, song.artistName))
		.limit(limit);
}

/** Every typed word, in any order, somewhere in the title or the artist. */
function holdsTyped(query: string, title: AnyColumn, artistName: AnyColumn) {
	return and(
		...searchWords(query).map(
			(word) =>
				sql`(${title} || ' ' || ${artistName}) ILIKE ${`%${word.replace(/[\\%_]/g, "\\$&")}%`}`,
		),
	);
}
