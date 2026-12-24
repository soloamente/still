import type { MusicProvider } from "@still/db";
import {
	readSyncedLibraryAlbums,
	readSyncedLibrarySongs,
	type SyncedSong,
} from "./music-library-cache";
import { isMadeInSense, setLibraryFavorite } from "./music-library-songs";
import { isSameAlbum, normalizeTitle } from "./music-map";
import { isSameSong } from "./music-names";

type NamedSong = { songId: string; title: string; artistName: string };

export type SyncedSongs = {
	/** Songs favorited on a connected service. */
	favorites: string[];
	/** Songs in a connected library, with the service they are on. */
	library: { songId: string; provider: MusicProvider }[];
};

const NONE: SyncedSongs = { favorites: [], library: [] };

/** Services have their own ids, so the songs are matched by name. */
export function matchSyncedSongs(
	songs: readonly NamedSong[],
	synced: readonly Pick<
		SyncedSong,
		"externalId" | "provider" | "title" | "artistName" | "isFavorite"
	>[],
): SyncedSongs {
	// Libraries hold thousands of songs: compare only the ones with the title.
	const byTitle = Map.groupBy(synced, ({ title }) => normalizeTitle(title));
	const matches = songs.map((song) => ({
		songId: song.songId,
		found: (byTitle.get(normalizeTitle(song.title)) ?? []).filter((entry) =>
			isSameSong(song, entry),
		),
	}));
	return {
		favorites: matches
			.filter(({ found }) => found.some(({ isFavorite }) => isFavorite))
			.map(({ songId }) => songId),
		library: matches.flatMap(({ songId, found }) => {
			const kept = found.find(({ externalId }) => !isMadeInSense(externalId));
			return kept ? [{ songId, provider: kept.provider }] : [];
		}),
	};
}

export async function readSyncedSongs(
	userId: string,
	songs: readonly NamedSong[],
): Promise<SyncedSongs> {
	if (songs.length === 0) return NONE;
	return matchSyncedSongs(songs, await readSyncedLibrarySongs(userId));
}

type NamedAlbum = { id: string; title: string; artistName: string };

/** The albums that are in a connected library, with the service. */
export async function readAlbumsInLibrary(
	userId: string,
	albums: readonly NamedAlbum[],
): Promise<{ id: string; provider: MusicProvider }[]> {
	if (albums.length === 0) return [];
	const rows = await readSyncedLibraryAlbums(userId);
	const byId = new Map(rows.map((row) => [row.albumId, row]));
	const byTitle = Map.groupBy(rows, ({ title }) => normalizeTitle(title));
	return albums.flatMap((album) => {
		const match =
			byId.get(album.id) ??
			byTitle
				.get(normalizeTitle(album.title))
				?.find((row) => isSameAlbum(row, album));
		return match ? [{ id: album.id, provider: match.provider }] : [];
	});
}

/** The service whose library has this album, if one does. */
export async function readAlbumLibrary(
	userId: string,
	album: NamedAlbum,
): Promise<MusicProvider | null> {
	const [match] = await readAlbumsInLibrary(userId, [album]);
	return match?.provider ?? null;
}

/** What the person has by one artist on connected services, favorites first. */
export function pickArtistSongs(
	artistName: string,
	synced: readonly SyncedSong[],
): SyncedSong[] {
	const artist = normalizeTitle(artistName);
	if (!artist) return [];
	const seen = new Map<string, SyncedSong>();
	for (const entry of synced) {
		const credit = normalizeTitle(entry.artistName);
		if (credit !== artist && !credit.startsWith(`${artist} and `)) continue;
		const known = seen.get(normalizeTitle(entry.title));
		seen.set(normalizeTitle(entry.title), {
			...(known && isMadeInSense(entry.externalId) ? known : entry),
			isFavorite: entry.isFavorite || Boolean(known?.isFavorite),
		});
	}
	return [...seen.values()].sort(
		(a, b) => Number(b.isFavorite) - Number(a.isFavorite),
	);
}

export const readArtistSongs = async (userId: string, artistName: string) =>
	pickArtistSongs(artistName, await readSyncedLibrarySongs(userId));

/** Takes the heart off the synced copy. The service itself is not changed. */
export async function clearSyncedFavorite(
	userId: string,
	song: { title: string; artistName: string },
): Promise<void> {
	const synced = await readSyncedLibrarySongs(userId);
	for (const { provider, title, artistName, isFavorite } of synced) {
		if (!isFavorite || !isSameSong(song, { title, artistName })) continue;
		await setLibraryFavorite(
			userId,
			provider,
			{ title, artistName, albumTitle: null, coverUrl: null, url: null },
			false,
		);
	}
}
