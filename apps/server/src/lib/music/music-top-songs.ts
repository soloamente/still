import { env } from "@still/env/server";

import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { appleSongsOf } from "./music-apple-search";
import { loadArtistDetail } from "./music-artist";
import { appleArtistFromLinks } from "./music-artist-catalogue";
import { markExplicit } from "./music-explicit";
import {
	coverUrlFromArchive,
	isMbid,
	normalizeTitle,
	type SongCard,
} from "./music-map";
import { fetchSongMetadata, loadAlbumDetail } from "./music-repository";
import {
	fetchListenCounts,
	listenBrainz,
	MusicSourceError,
} from "./music-sources";

export type TopSong = SongCard & { listenCount: number };

type LbTopRecording = {
	recording_mbid?: string;
	recording_name?: string;
	artist_name?: string;
	release_name?: string;
	caa_id?: number | null;
	caa_release_mbid?: string | null;
	length?: number | null;
	total_listen_count?: number;
};

const TOP_SONGS = 10;
/** Albums looked through when ListenBrainz has no token to answer with. */
const ALBUMS_READ = 6;
const TTL_SEC = 24 * 60 * 60;
const memory = new BoundedTtlCache<TopSong[]>(60 * 60_000, 200);

/** The first ten. A live take or remaster of a song already in is skipped. */
function firstOfEach(songs: readonly TopSong[]): TopSong[] {
	const seen = new Set<string>();
	return songs
		.filter(({ title }) => {
			const name = normalizeTitle(title) || title;
			const isNew = !seen.has(name);
			seen.add(name);
			return isNew;
		})
		.slice(0, TOP_SONGS);
}

export function pickTopSongs(
	rows: readonly LbTopRecording[],
	artistId: string,
): TopSong[] {
	return firstOfEach(
		rows.flatMap((row): TopSong[] =>
			isMbid(row.recording_mbid) && row.recording_name
				? [
						{
							id: row.recording_mbid,
							title: row.recording_name,
							artistName: row.artist_name ?? "Unknown artist",
							artistId,
							albumId: null,
							albumTitle: row.release_name ?? null,
							coverUrl: coverUrlFromArchive(row.caa_release_mbid, row.caa_id),
							lengthMs: row.length ?? null,
							listenCount: row.total_listen_count ?? 0,
						},
					]
				: [],
		),
	);
}

/** Every song of the artist, ranked by ListenBrainz. */
async function rankedSongs(
	artistId: string,
	token: string,
): Promise<TopSong[]> {
	const rows = await listenBrainz<LbTopRecording[]>(
		`popularity/top-recordings-for-artist/${artistId}`,
		{},
		{ token },
	);
	const songs = pickTopSongs(rows, artistId);
	// Only for the way to the album, so the list does without it if need be.
	const metadata = await fetchSongMetadata(songs.map(({ id }) => id)).catch(
		(error: unknown) => {
			console.warn("[music] albums of the top songs unavailable", error);
			return new Map() as Awaited<ReturnType<typeof fetchSongMetadata>>;
		},
	);
	return songs.map((song) => {
		const albumId = metadata.get(song.id)?.release?.release_group_mbid;
		return { ...song, albumId: isMbid(albumId) ? albumId : null };
	});
}

/** The most played songs of their most played albums. */
async function songsOfTopAlbums(artistId: string): Promise<TopSong[]> {
	const artist = await loadArtistDetail(artistId);
	if (!artist) return [];
	const albums = [...artist.albums, ...artist.eps]
		.sort((a, b) => (b.listenCount ?? 0) - (a.listenCount ?? 0))
		.slice(0, ALBUMS_READ);
	const details = await Promise.all(
		albums.map(({ id }) => loadAlbumDetail(id)),
	);
	if (details.some((detail) => detail?.tracksFailed)) {
		throw new MusicSourceError("tracks of the top albums unavailable", 503);
	}
	const songs = albums.flatMap((card, index) =>
		(details[index]?.tracks ?? []).map(
			(track): SongCard => ({
				id: track.songId,
				title: track.title,
				artistName: track.artistName ?? card.artistName,
				artistId,
				albumId: card.id,
				albumTitle: card.title,
				coverUrl: card.coverUrl,
				lengthMs: track.lengthMs,
			}),
		),
	);
	const counts = await fetchListenCounts(
		"recording",
		songs.map(({ id }) => id),
	);
	if (songs.length > 0 && counts.size === 0) {
		throw new MusicSourceError("listen counts unavailable", 503);
	}
	return firstOfEach(
		songs
			.map((song) => ({ ...song, listenCount: counts.get(song.id) ?? 0 }))
			.filter(({ listenCount }) => listenCount > 0)
			.sort((a, b) => b.listenCount - a.listenCount),
	);
}

/** Apple's list says which are explicit. Without it the songs just go unmarked. */
async function withExplicitMarks(
	artistId: string,
	songs: TopSong[],
): Promise<TopSong[]> {
	if (songs.length === 0) return songs;
	try {
		const artist = await loadArtistDetail(artistId);
		const appleId = appleArtistFromLinks(artist?.links ?? []);
		if (!appleId) return songs;
		return markExplicit(songs, await appleSongsOf(appleId));
	} catch (error) {
		console.warn("[music] explicit marks of the top songs unavailable", error);
		return songs;
	}
}

async function readTopSongs(artistId: string): Promise<TopSong[]> {
	const token = env.LISTENBRAINZ_TOKEN;
	if (token) {
		try {
			return await rankedSongs(artistId, token);
		} catch (error) {
			console.warn("[music] ranked top songs unavailable", error);
		}
	}
	return songsOfTopAlbums(artistId);
}

export async function loadTopSongs(artistId: string): Promise<TopSong[]> {
	const known = memory.get(artistId);
	if (known) return known;
	const songs = await cachedRead(
		await cacheRedis(),
		`sense:music:top-songs:v4:${artistId}`,
		TTL_SEC,
		async () => withExplicitMarks(artistId, await readTopSongs(artistId)),
	);
	memory.set(artistId, songs);
	return songs;
}
