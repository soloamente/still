import { db, musicLog, song } from "@still/db";
import { desc, eq } from "drizzle-orm";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { findAppleSong } from "./music-apple-search";
import { matchPlayingAlbum } from "./music-connections";
import { type MusicLogView, readMusicLog } from "./music-logs";
import { isSameSong, withoutGuests } from "./music-names";
import { loadAlbumDetail } from "./music-repository";
import { searchMusic } from "./music-search";
import { requestJson } from "./music-sources";

type SongName = { title: string; artistName: string };
export type PlayingSong = SongName & { id: string };

const pickSong = (entry: PlayingSong): PlayingSong => ({
	id: entry.id,
	title: entry.title,
	artistName: entry.artistName,
});

async function findOnAlbum(
	playing: SongName,
	albumTitle: string | null,
): Promise<PlayingSong | null> {
	if (!albumTitle) return null;
	const album = await matchPlayingAlbum({
		title: albumTitle,
		artistName: playing.artistName,
	});
	const detail = album ? await loadAlbumDetail(album.id) : null;
	const track = detail?.tracks.find((entry) => isSameSong(playing, entry));
	return track ? pickSong({ ...track, id: track.songId }) : null;
}

const LOOKUP_URL = "https://labs.api.listenbrainz.org/acr-lookup/json";

/** ListenBrainz's own matcher: an exact artist and title in, one song out. */
async function findByName(playing: SongName): Promise<PlayingSong | null> {
	const query = new URLSearchParams({
		artist_credit_name: playing.artistName,
		recording_name: withoutGuests(playing.title),
	});
	const rows = (await requestJson(`${LOOKUP_URL}?${query}`)) as {
		recording_mbid?: string | null;
		recording_name?: string | null;
		artist_credit_name?: string | null;
	}[];
	const row = Array.isArray(rows) ? rows[0] : undefined;
	if (!row?.recording_mbid || !row.recording_name) return null;
	const song = {
		id: row.recording_mbid,
		title: row.recording_name,
		artistName: row.artist_credit_name ?? playing.artistName,
	};
	return isSameSong(playing, song) ? song : null;
}

async function findBySearch(playing: SongName): Promise<PlayingSong | null> {
	const artist = playing.artistName.split(",")[0] ?? "";
	// Signs like a slash make the search miss songs it has.
	const query = `${withoutGuests(playing.title)} ${artist}`
		.replace(/[^\p{L}\p{N}\p{M}'’]+/gu, " ")
		.trim();
	const { songs } = await searchMusic(query, "songs");
	const match = songs.find((entry) => isSameSong(playing, entry));
	return match ? pickSong(match) : null;
}

/** Many songs, above all singles from outside the US and UK, only Apple has. */
async function findOnApple(playing: SongName): Promise<PlayingSong | null> {
	const song = await findAppleSong(playing);
	return song ? pickSong(song) : null;
}

const matches = new BoundedTtlCache<PlayingSong>(60 * 60_000, 1_000);

const orNull = (find: Promise<PlayingSong | null>) =>
	find.catch((error: unknown) => {
		console.warn("[music] looking up the playing song failed", error);
		return null;
	});

/**
 * The Sense song for one that plays on a service. The quick matcher goes first,
 * because the person is waiting on a button; the slow ways cover what it misses.
 */
export async function matchPlayingSong(
	playing: SongName & { albumTitle: string | null },
): Promise<PlayingSong | null> {
	const key =
		`${playing.title}|${playing.artistName}|${playing.albumTitle}`.toLowerCase();
	const cached = matches.get(key);
	if (cached) return cached;
	const match =
		(await orNull(findByName(playing))) ??
		(await orNull(findOnAlbum(playing, playing.albumTitle))) ??
		(await orNull(findOnApple(playing))) ??
		(await findBySearch(playing));
	if (match) matches.set(key, match);
	return match;
}

const LOGS_CHECKED = 2_000;

/** The viewer's log for a playing song, by name alone, so no catalogue is asked. */
export async function readPlayingSongLog(
	userId: string,
	playing: SongName,
): Promise<{ song: PlayingSong; log: MusicLogView } | null> {
	const rows = await db
		.select({ id: song.mbid, title: song.title, artistName: song.artistName })
		.from(musicLog)
		.innerJoin(song, eq(musicLog.songMbid, song.mbid))
		.where(eq(musicLog.userId, userId))
		.orderBy(desc(musicLog.listenedAt))
		.limit(LOGS_CHECKED);
	const match = rows.find((row) => isSameSong(playing, row));
	const log = match ? await readMusicLog(userId, { songId: match.id }) : null;
	return match && log ? { song: match, log } : null;
}
