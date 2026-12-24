import {
	db,
	type MusicProvider,
	musicLibraryAlbum,
	musicLibrarySong,
} from "@still/db";
import { eq } from "drizzle-orm";
import { BoundedTtlCache } from "../bounded-ttl-cache";

export type SyncedSong = {
	externalId: string;
	provider: MusicProvider;
	title: string;
	artistName: string;
	albumTitle: string | null;
	coverUrl: string | null;
	isFavorite: boolean;
};

export type SyncedAlbum = {
	provider: MusicProvider;
	albumId: string | null;
	title: string;
	artistName: string;
};

const TTL_MS = 5 * 60_000;
const PEOPLE = 50;
/** A library is thousands of rows, and one page asks for it several times. */
const songs = new BoundedTtlCache<Promise<SyncedSong[]>>(TTL_MS, PEOPLE);
const albums = new BoundedTtlCache<Promise<SyncedAlbum[]>>(TTL_MS, PEOPLE);

/** Call after any change to what a service brought in. */
export function forgetSyncedLibrary(userId: string): void {
	songs.delete(userId);
	albums.delete(userId);
}

function shared<T>(
	cache: BoundedTtlCache<Promise<T>>,
	userId: string,
	read: () => Promise<T>,
): Promise<T> {
	const known = cache.get(userId);
	if (known) return known;
	const pending = read();
	cache.set(userId, pending);
	pending.catch(() => {
		if (cache.get(userId) === pending) cache.delete(userId);
	});
	return pending;
}

export const readSyncedLibrarySongs = (userId: string): Promise<SyncedSong[]> =>
	shared(songs, userId, async () =>
		db
			.select({
				externalId: musicLibrarySong.externalId,
				provider: musicLibrarySong.provider,
				title: musicLibrarySong.title,
				artistName: musicLibrarySong.artistName,
				albumTitle: musicLibrarySong.albumTitle,
				coverUrl: musicLibrarySong.coverUrl,
				isFavorite: musicLibrarySong.isFavorite,
			})
			.from(musicLibrarySong)
			.where(eq(musicLibrarySong.userId, userId)),
	);

export const readSyncedLibraryAlbums = (
	userId: string,
): Promise<SyncedAlbum[]> =>
	shared(albums, userId, async () =>
		db
			.select({
				provider: musicLibraryAlbum.provider,
				albumId: musicLibraryAlbum.albumMbid,
				title: musicLibraryAlbum.title,
				artistName: musicLibraryAlbum.artistName,
			})
			.from(musicLibraryAlbum)
			.where(eq(musicLibraryAlbum.userId, userId)),
	);
