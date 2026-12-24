import {
	album,
	db,
	type MusicProvider,
	musicConnection,
	musicLibraryAlbum,
	musicListen,
	musicLog,
} from "@still/db";
import { env } from "@still/env/server";
import { and, asc, desc, eq, lt, notInArray, sql } from "drizzle-orm";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { forgetSyncedLibrary } from "./music-library-cache";
import { countLibrarySongs, deleteLibrarySongs } from "./music-library-songs";
import {
	type AlbumCard,
	isMbid,
	isSameAlbum,
	luceneEscape,
	markRepeats,
	normalizeTitle,
} from "./music-map";
import { FIRST_SLOT } from "./music-plays";
import { findAlbums } from "./music-search";
import { appleReader, isAppleMusicConfigured } from "./provider-apple";
import { isLastfmConfigured, lastfmReader } from "./provider-lastfm";
import { listenBrainzReader } from "./provider-listenbrainz";
import {
	isSpotifyConfigured,
	refreshSpotify,
	spotifyReader,
} from "./provider-spotify";
import {
	CIDER_ALBUMS_LIMIT,
	LIBRARY_LIMIT,
	MUSIC_PROVIDERS,
	type ProviderAlbum,
	type ProviderListen,
	type ProviderPlaying,
	type ProviderReader,
	type ProviderSession,
	type ProviderTokens,
	ReconnectNeededError,
} from "./provider-types";
import { openToken, sealToken } from "./token-box";

/** Cider has none: it runs on the person's computer, so their browser reads it. */
const READERS: Partial<Record<MusicProvider, ProviderReader>> = {
	spotify: spotifyReader,
	apple: appleReader,
	lastfm: lastfmReader,
	listenbrainz: listenBrainzReader,
};

const CONFIGURED: Record<MusicProvider, () => boolean> = {
	spotify: isSpotifyConfigured,
	apple: isAppleMusicConfigured,
	lastfm: isLastfmConfigured,
	listenbrainz: () => true,
	cider: () => true,
};

const INSERT_CHUNK = 100;
const REFRESH_EARLY_MS = 60_000;

type ConnectionRow = typeof musicConnection.$inferSelect;

export function isProviderConfigured(provider: MusicProvider): boolean {
	return CONFIGURED[provider]();
}

const connectionWhere = (userId: string, provider: MusicProvider) =>
	and(
		eq(musicConnection.userId, userId),
		eq(musicConnection.provider, provider),
	);

const tokenOwner = (userId: string, provider: MusicProvider) =>
	`${userId}:${provider}`;

function sealTokens(
	userId: string,
	provider: MusicProvider,
	tokens: ProviderTokens,
) {
	const owner = tokenOwner(userId, provider);
	const seal = (token: string) =>
		sealToken(token, owner, env.BETTER_AUTH_SECRET);
	return {
		accessTokenEnc: seal(tokens.accessToken),
		expiresAt: tokens.expiresAt,
		// A refresh answer often leaves the refresh token out: keep the old one.
		...(tokens.refreshToken
			? { refreshTokenEnc: seal(tokens.refreshToken) }
			: {}),
	};
}

export async function saveConnection(input: {
	userId: string;
	provider: MusicProvider;
	accountName: string | null;
	tokens: ProviderTokens | null;
}): Promise<void> {
	const { userId, provider } = input;
	const values = {
		accountName: input.accountName,
		...(input.tokens ? sealTokens(userId, provider, input.tokens) : {}),
		needsReconnect: false,
	};
	const [previous] = await db
		.select({ accountName: musicConnection.accountName })
		.from(musicConnection)
		.where(connectionWhere(userId, provider))
		.limit(1);
	if (previous && previous.accountName !== input.accountName) {
		await deleteImported(userId, provider);
	}
	await db
		.insert(musicConnection)
		.values({ userId, provider, ...values })
		.onConflictDoUpdate({
			target: [musicConnection.userId, musicConnection.provider],
			set: values,
		});
}

async function deleteImported(userId: string, provider: MusicProvider) {
	await deleteLibrarySongs(userId, provider);
	await db
		.delete(musicLibraryAlbum)
		.where(
			and(
				eq(musicLibraryAlbum.userId, userId),
				eq(musicLibraryAlbum.provider, provider),
			),
		);
	forgetSyncedLibrary(userId);
	await db
		.delete(musicListen)
		.where(
			and(eq(musicListen.userId, userId), eq(musicListen.provider, provider)),
		);
}

export async function disconnect(userId: string, provider: MusicProvider) {
	// Tokens first: they matter most if a later delete fails.
	await db.delete(musicConnection).where(connectionWhere(userId, provider));
	await deleteImported(userId, provider);
	playing.delete(tokenOwner(userId, provider));
}

export async function setShowListening(
	userId: string,
	provider: MusicProvider,
	showListening: boolean,
) {
	await db
		.update(musicConnection)
		.set({ showListening })
		.where(connectionWhere(userId, provider));
}

/** Never includes tokens. */
export async function listConnections(userId: string) {
	const rows = await db
		.select({
			provider: musicConnection.provider,
			accountName: musicConnection.accountName,
			needsReconnect: musicConnection.needsReconnect,
			showListening: musicConnection.showListening,
			lastSyncedAt: musicConnection.lastSyncedAt,
		})
		.from(musicConnection)
		.where(eq(musicConnection.userId, userId));
	return MUSIC_PROVIDERS.map((provider) => {
		const row = rows.find((entry) => entry.provider === provider);
		return {
			provider,
			isAvailable: isProviderConfigured(provider),
			canShowListening: Boolean(READERS[provider]?.playing),
			isConnected: Boolean(row),
			accountName: row?.accountName ?? null,
			needsReconnect: row?.needsReconnect ?? false,
			showListening: row?.showListening ?? false,
			lastSyncedAt: row?.lastSyncedAt ?? null,
		};
	});
}

const refreshing = new Map<string, Promise<ProviderTokens>>();

/** A refresh token works once, so reads at the same time share one refresh. */
function refreshOnce(row: ConnectionRow, refreshToken: string) {
	const key = tokenOwner(row.userId, row.provider);
	const pending =
		refreshing.get(key) ??
		(async () => {
			const tokens = await refreshSpotify(refreshToken);
			await db
				.update(musicConnection)
				.set(sealTokens(row.userId, row.provider, tokens))
				.where(connectionWhere(row.userId, row.provider));
			return tokens;
		})().finally(() => refreshing.delete(key));
	refreshing.set(key, pending);
	return pending;
}

async function openSession(row: ConnectionRow): Promise<ProviderSession> {
	const accountName = row.accountName ?? "";
	if (row.provider === "lastfm" || row.provider === "listenbrainz") {
		return { accessToken: "", accountName };
	}
	const open = (sealed: string | null) =>
		openToken(
			sealed,
			tokenOwner(row.userId, row.provider),
			env.BETTER_AUTH_SECRET,
		);
	const accessToken = open(row.accessTokenEnc);
	const isExpired =
		row.expiresAt != null &&
		row.expiresAt.getTime() < Date.now() + REFRESH_EARLY_MS;
	if (accessToken && !isExpired) return { accessToken, accountName };
	const refreshToken = open(row.refreshTokenEnc);
	if (row.provider !== "spotify" || !refreshToken) {
		throw new ReconnectNeededError(row.provider);
	}
	const tokens = await refreshOnce(row, refreshToken);
	return { accessToken: tokens.accessToken, accountName };
}

/** Runs one read with a live session, and remembers when only the person can fix it. */
async function withSession<T>(
	row: ConnectionRow,
	read: (reader: ProviderReader, session: ProviderSession) => Promise<T>,
): Promise<T> {
	const reader = READERS[row.provider];
	if (!reader) throw new Error(`${row.provider} is read in the browser`);
	try {
		return await read(reader, await openSession(row));
	} catch (error) {
		if (error instanceof ReconnectNeededError) {
			await db
				.update(musicConnection)
				.set({
					needsReconnect: true,
					accessTokenEnc: null,
					refreshTokenEnc: null,
				})
				// Only the tokens that failed: another read may have saved new ones.
				.where(
					and(
						connectionWhere(row.userId, row.provider),
						row.refreshTokenEnc
							? eq(musicConnection.refreshTokenEnc, row.refreshTokenEnc)
							: undefined,
					),
				);
		}
		throw error;
	}
}

async function readConnection(userId: string, provider: MusicProvider) {
	const [row] = await db
		.select()
		.from(musicConnection)
		.where(connectionWhere(userId, provider))
		.limit(1);
	return row ?? null;
}

/** Reads the library and recent plays again. False when not connected. */
export async function syncConnection(
	userId: string,
	provider: MusicProvider,
): Promise<{ albums: number } | null> {
	const row = await readConnection(userId, provider);
	if (!row || !READERS[provider]) return null;
	const { library, recent } = await withSession(
		row,
		async (reader, session) => {
			const [albums, plays] = await Promise.all([
				reader.library(session),
				reader.recent(session),
			]);
			return { library: albums, recent: plays };
		},
	);
	return storeImport(userId, provider, library, recent);
}

/** What the browser read from Cider. Connects it the first time. */
export async function importFromCider(
	userId: string,
	library: ProviderAlbum[],
	recent: ProviderListen[],
): Promise<{ albums: number }> {
	await saveConnection({
		userId,
		provider: "cider",
		accountName: null,
		tokens: null,
	});
	return storeImport(userId, "cider", library, recent, CIDER_ALBUMS_LIMIT);
}

async function storeImport(
	userId: string,
	provider: MusicProvider,
	library: ProviderAlbum[],
	recent: ProviderListen[],
	limit = LIBRARY_LIMIT,
): Promise<{ albums: number }> {
	const albums = [
		...new Map(library.map((entry) => [entry.externalId, entry])).values(),
	].slice(0, limit);

	for (let start = 0; start < albums.length; start += INSERT_CHUNK) {
		await db
			.insert(musicLibraryAlbum)
			.values(
				albums.slice(start, start + INSERT_CHUNK).map((entry, index) => ({
					...entry,
					userId,
					provider,
					position: start + index,
				})),
			)
			.onConflictDoUpdate({
				target: [
					musicLibraryAlbum.userId,
					musicLibraryAlbum.provider,
					musicLibraryAlbum.externalId,
				],
				set: {
					title: sql`excluded.title`,
					artistName: sql`excluded.artist_name`,
					coverUrl: sql`excluded.cover_url`,
					url: sql`excluded.url`,
					playCount: sql`excluded.play_count`,
					addedAt: sql`excluded.added_at`,
					position: sql`excluded.position`,
					// Keep a match found earlier when the service doesn't give one.
					albumMbid: sql`COALESCE(excluded.album_mbid, ${musicLibraryAlbum.albumMbid})`,
				},
			});
	}
	// Removed last, so a failed write never leaves an empty shelf.
	const kept = albums.map((entry) => entry.externalId);
	await db
		.delete(musicLibraryAlbum)
		.where(
			and(
				eq(musicLibraryAlbum.userId, userId),
				eq(musicLibraryAlbum.provider, provider),
				kept.length > 0
					? notInArray(musicLibraryAlbum.externalId, kept)
					: undefined,
			),
		);
	forgetSyncedLibrary(userId);

	await db
		.delete(musicListen)
		.where(
			and(
				eq(musicListen.userId, userId),
				eq(musicListen.provider, provider),
				lt(musicListen.position, FIRST_SLOT),
			),
		);
	if (recent.length > 0) {
		await db
			.insert(musicListen)
			.values(
				recent.map((entry, position) => ({
					...entry,
					userId,
					provider,
					position,
				})),
			)
			.onConflictDoNothing();
	}
	await db
		.update(musicConnection)
		.set({ lastSyncedAt: new Date(), needsReconnect: false })
		.where(connectionWhere(userId, provider));
	return { albums: albums.length };
}

/** Synced music, for the diary. It never becomes a log by itself. */
export async function readLibrary(userId: string) {
	const [albums, recent, logged, songCounts] = await Promise.all([
		db
			.select({
				provider: musicLibraryAlbum.provider,
				externalId: musicLibraryAlbum.externalId,
				title: musicLibraryAlbum.title,
				artistName: musicLibraryAlbum.artistName,
				coverUrl: musicLibraryAlbum.coverUrl,
				url: musicLibraryAlbum.url,
				playCount: musicLibraryAlbum.playCount,
				albumId: musicLibraryAlbum.albumMbid,
			})
			.from(musicLibraryAlbum)
			.where(eq(musicLibraryAlbum.userId, userId))
			.orderBy(
				sql`${musicLibraryAlbum.addedAt} DESC NULLS LAST`,
				asc(musicLibraryAlbum.position),
			),
		db
			.select({
				provider: musicListen.provider,
				title: musicListen.title,
				artistName: musicListen.artistName,
				albumTitle: musicListen.albumTitle,
				coverUrl: musicListen.coverUrl,
				url: musicListen.url,
				playedAt: musicListen.playedAt,
				albumId: musicListen.albumMbid,
			})
			.from(musicListen)
			.where(
				and(
					eq(musicListen.userId, userId),
					lt(musicListen.position, FIRST_SLOT),
				),
			)
			.orderBy(desc(musicListen.playedAt), asc(musicListen.position))
			.limit(100),
		db
			.select({
				id: album.mbid,
				title: album.title,
				artistName: album.artistName,
			})
			.from(musicLog)
			.innerJoin(album, eq(musicLog.albumMbid, album.mbid))
			.where(eq(musicLog.userId, userId)),
		countLibrarySongs(userId),
	]);
	return { albums: markRepeats(albums, logged), recent, songCounts };
}

/** Finds an outside album in the catalogue by title and artist. */
export async function matchAlbum(target: {
	title: string;
	artistName: string;
}): Promise<AlbumCard | null> {
	const title = luceneEscape(normalizeTitle(target.title));
	const artist = luceneEscape(
		normalizeTitle(target.artistName.split(",")[0] ?? ""),
	);
	if (!title || !artist) return null;
	const found = await findAlbums(
		`releasegroup:(${title}) AND artist:(${artist})`,
	);
	const main = { ...target, artistName: target.artistName.split(",")[0] ?? "" };
	return found.find((card) => isSameAlbum(main, card)) ?? null;
}

const matches = new BoundedTtlCache<{ album: AlbumCard | null }>(
	60 * 60_000,
	1_000,
);

/** The catalogue album for a song that is playing, looked up once an hour. */
export async function matchPlayingAlbum(target: {
	title: string;
	artistName: string;
}): Promise<AlbumCard | null> {
	const key = `${target.title}|${target.artistName}`.toLowerCase();
	const cached = matches.get(key);
	if (cached) return cached.album;
	const found = await matchAlbum(target);
	matches.set(key, { album: found });
	return found;
}

/** The Sense album for a library row. The answer is kept for next time. */
export async function matchLibraryAlbum(
	userId: string,
	provider: MusicProvider,
	externalId: string,
): Promise<string | null> {
	const where = and(
		eq(musicLibraryAlbum.userId, userId),
		eq(musicLibraryAlbum.provider, provider),
		eq(musicLibraryAlbum.externalId, externalId),
	);
	const [row] = await db.select().from(musicLibraryAlbum).where(where).limit(1);
	if (!row) return null;
	if (isMbid(row.albumMbid)) return row.albumMbid;
	const albumMbid = (await matchAlbum(row))?.id ?? null;
	if (albumMbid)
		await db.update(musicLibraryAlbum).set({ albumMbid }).where(where);
	return albumMbid;
}

export type NowListening = Omit<ProviderPlaying, "playedAt" | "albumMbid"> & {
	provider: MusicProvider;
	albumId: string | null;
};

/** Short, because several people can look at one profile at the same time. */
const playing = new BoundedTtlCache<{ now: NowListening | null }>(
	20_000,
	2_000,
);

async function readPlaying(row: ConnectionRow): Promise<NowListening | null> {
	const key = tokenOwner(row.userId, row.provider);
	const cached = playing.get(key);
	if (cached) return cached.now;
	let now: NowListening | null = null;
	try {
		const listen = await withSession(row, (reader, session) =>
			reader.playing ? reader.playing(session) : Promise.resolve(null),
		);
		if (listen) {
			const { playedAt: _playedAt, albumMbid, ...rest } = listen;
			now = { ...rest, provider: row.provider, albumId: albumMbid };
		}
	} catch (error) {
		if (!(error instanceof ReconnectNeededError)) {
			console.warn(`[music] ${row.provider} now playing failed`, error);
		}
	}
	playing.set(key, { now });
	return now;
}

export async function readNowListening(
	userId: string,
	{ onlyShared }: { onlyShared: boolean },
): Promise<NowListening | null> {
	const rows = await db
		.select()
		.from(musicConnection)
		.where(
			and(
				eq(musicConnection.userId, userId),
				eq(musicConnection.needsReconnect, false),
				onlyShared ? eq(musicConnection.showListening, true) : undefined,
			),
		);
	const found = await Promise.all(
		rows
			.filter(
				(row) =>
					READERS[row.provider]?.playing && isProviderConfigured(row.provider),
			)
			.map(readPlaying),
	);
	const active = found.find((now) => now?.isPlaying);
	// A paused song is only for the person who paused it.
	return active ?? (onlyShared ? null : (found.find((now) => now) ?? null));
}
