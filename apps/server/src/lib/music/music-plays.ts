import {
	db,
	type MusicProvider,
	musicConnection,
	musicListen,
} from "@still/db";
import { and, desc, eq, gte, max, ne, sql } from "drizzle-orm";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { readSyncedLibraryAlbums } from "./music-library-cache";
import { isSameAlbum, normalizeTitle } from "./music-map";
import { lastfmReader } from "./provider-lastfm";
import { listenBrainzReader } from "./provider-listenbrainz";
import type { ProviderListen } from "./provider-types";

const DAY_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;

/**
 * Dated plays are kept for about six weeks. Each has a place made from the two
 * minutes it started in, so a play that is read twice is stored once and the
 * oldest places are used again. Places below `FIRST_SLOT` are a service's own
 * recent list, replaced on every sync.
 */
export const FIRST_SLOT = 1_000;
const SLOT_MS = 2 * 60_000;
const SLOTS = 30_000;
const KEPT_MS = SLOTS * SLOT_MS;

export const playSlot = (playedAt: Date): number =>
	FIRST_SLOT + (Math.floor(playedAt.getTime() / SLOT_MS) % SLOTS);

/** An older play would take the place of a newer one. */
export const isFreshPlay = (playedAt: Date, now = Date.now()): boolean =>
	playedAt.getTime() <= now + 60_000 && now - playedAt.getTime() < KEPT_MS;

/** Adds plays that have a time. Reading the same ones again changes nothing. */
export async function storePlays(
	userId: string,
	provider: MusicProvider,
	plays: readonly ProviderListen[],
): Promise<void> {
	const rows = new Map(
		plays.flatMap((play) =>
			play.playedAt && isFreshPlay(play.playedAt)
				? [
						[
							playSlot(play.playedAt),
							{ ...play, userId, provider, position: playSlot(play.playedAt) },
						] as const,
					]
				: [],
		),
	);
	if (rows.size === 0) return;
	await db
		.insert(musicListen)
		.values([...rows.values()])
		.onConflictDoUpdate({
			target: [musicListen.userId, musicListen.provider, musicListen.position],
			set: {
				title: sql`excluded.title`,
				artistName: sql`excluded.artist_name`,
				albumTitle: sql`excluded.album_title`,
				coverUrl: sql`excluded.cover_url`,
				url: sql`excluded.url`,
				playedAt: sql`excluded.played_at`,
				albumMbid: sql`excluded.album_mbid`,
			},
		});
}

const PLAY_READERS = { listenbrainz: listenBrainzReader, lastfm: lastfmReader };
/** Nobody waits on a slow service for longer than this. */
const REFRESH_MS = 10 * 60_000;
const PEOPLE = 500;
const refreshes = new BoundedTtlCache<Promise<void>>(REFRESH_MS, PEOPLE);

async function readNewPlays(userId: string): Promise<void> {
	const monthAgo = new Date(Date.now() - MONTH_MS);
	const [connections, latest] = await Promise.all([
		db
			.select({
				provider: musicConnection.provider,
				accountName: musicConnection.accountName,
			})
			.from(musicConnection)
			.where(eq(musicConnection.userId, userId)),
		db
			.select({
				provider: musicListen.provider,
				playedAt: max(musicListen.playedAt),
			})
			.from(musicListen)
			.where(
				and(
					eq(musicListen.userId, userId),
					gte(musicListen.position, FIRST_SLOT),
				),
			)
			.groupBy(musicListen.provider),
	]);
	await Promise.all(
		connections.map(async ({ provider, accountName }) => {
			if (provider !== "listenbrainz" && provider !== "lastfm") return;
			const last = latest.find((row) => row.provider === provider)?.playedAt;
			const since = last && last > monthAgo ? last : monthAgo;
			try {
				if (!accountName) return;
				const plays = await PLAY_READERS[provider].plays?.(accountName, since);
				await storePlays(userId, provider, plays ?? []);
			} catch (error) {
				console.warn(`[music] ${provider} plays weren't read`, error);
			}
		}),
	);
}

/** Last.fm and ListenBrainz have every play with its time. */
function refreshPlays(userId: string): Promise<void> {
	const known = refreshes.get(userId);
	if (known) return known;
	const pending = readNewPlays(userId);
	refreshes.set(userId, pending);
	pending.catch(() => refreshes.delete(userId));
	return pending;
}

/** Two open tabs report the same play a moment apart. */
const SAME_PLAY_MS = 90_000;

/** One song heard in Cider. False when Cider isn't connected to this account. */
export async function recordCiderPlay(
	userId: string,
	play: ProviderListen & { playedAt: Date },
): Promise<boolean> {
	const [connected] = await db
		.select({ provider: musicConnection.provider })
		.from(musicConnection)
		.where(
			and(
				eq(musicConnection.userId, userId),
				eq(musicConnection.provider, "cider"),
			),
		)
		.limit(1);
	if (!connected) return false;
	const [last] = await db
		.select({ title: musicListen.title, playedAt: musicListen.playedAt })
		.from(musicListen)
		.where(
			and(
				eq(musicListen.userId, userId),
				eq(musicListen.provider, "cider"),
				gte(musicListen.position, FIRST_SLOT),
			),
		)
		.orderBy(desc(musicListen.playedAt))
		.limit(1);
	const isRepeat =
		last?.title === play.title &&
		last.playedAt !== null &&
		Math.abs(play.playedAt.getTime() - last.playedAt.getTime()) < SAME_PLAY_MS;
	if (!isRepeat) await storePlays(userId, "cider", [play]);
	return true;
}

type Play = {
	provider: MusicProvider;
	title: string;
	artistName: string;
	albumTitle: string | null;
	coverUrl: string | null;
	url: string | null;
	albumId: string | null;
	playedAt: Date;
};

type Counted = { latest: Play; week: number; month: number };

/** What keeps coming back: this many plays in the last 7 or 30 days. */
const ALBUM_PLAYS = { week: 5, month: 10 };
const SONG_PLAYS = { week: 3, month: 6 };
/** One song on repeat is a song in rotation, not its album. */
const ALBUM_SONGS = 2;
const ROTATION_MAX = 30;

const isOften = (count: Counted, atLeast: { week: number; month: number }) =>
	count.week >= atLeast.week || count.month >= atLeast.month;

const byPlays = (a: Counted, b: Counted) =>
	b.week - a.week || b.month - a.month;

const mainArtist = (name: string) => normalizeTitle(name.split(",")[0] ?? "");

/** A player can also report to Last.fm, so services are compared, never added. */
function countSong(plays: Play[], now: number): Counted {
	const perService = [
		...Map.groupBy(plays, ({ provider }) => provider).values(),
	];
	const most = (since: number) =>
		Math.max(
			...perService.map(
				(own) =>
					own.filter(({ playedAt }) => now - playedAt.getTime() < since).length,
			),
		);
	const latest = plays.reduce((a, b) => (b.playedAt > a.playedAt ? b : a));
	return { latest, week: most(WEEK_MS), month: most(MONTH_MS) };
}

export function pickRotation(
	plays: readonly Play[],
	now = Date.now(),
): { albums: Counted[]; songs: Counted[] } {
	const songs = [
		...Map.groupBy(
			plays.filter(({ playedAt }) => now - playedAt.getTime() < MONTH_MS),
			(play) => `${normalizeTitle(play.title)}|${mainArtist(play.artistName)}`,
		).values(),
	].map((own) => countSong(own, now));
	const albums = [
		...Map.groupBy(
			songs.filter(({ latest }) => latest.albumTitle),
			({ latest }) =>
				`${normalizeTitle(latest.albumTitle ?? "")}|${mainArtist(latest.artistName)}`,
		).values(),
	]
		.filter((own) => own.length >= ALBUM_SONGS)
		.map((own) => ({
			latest: own.reduce((a, b) =>
				b.latest.playedAt > a.latest.playedAt ? b : a,
			).latest,
			week: own.reduce((sum, { week }) => sum + week, 0),
			month: own.reduce((sum, { month }) => sum + month, 0),
		}));
	return {
		albums: albums
			.filter((entry) => isOften(entry, ALBUM_PLAYS))
			.sort(byPlays)
			.slice(0, ROTATION_MAX),
		songs: songs
			.filter((entry) => isOften(entry, SONG_PLAYS))
			.sort(byPlays)
			.slice(0, ROTATION_MAX),
	};
}

/** Albums and songs the person plays often now, by their own dated plays. */
export async function readRotation(userId: string) {
	await refreshPlays(userId);
	const [rows, library] = await Promise.all([
		db
			.select({
				provider: musicListen.provider,
				title: musicListen.title,
				artistName: musicListen.artistName,
				albumTitle: musicListen.albumTitle,
				coverUrl: musicListen.coverUrl,
				url: musicListen.url,
				albumId: musicListen.albumMbid,
				playedAt: musicListen.playedAt,
			})
			.from(musicListen)
			.where(
				and(
					eq(musicListen.userId, userId),
					// Spotify doesn't allow counting what it sends.
					ne(musicListen.provider, "spotify"),
					gte(musicListen.position, FIRST_SLOT),
					gte(musicListen.playedAt, new Date(Date.now() - MONTH_MS)),
				),
			),
		readSyncedLibraryAlbums(userId),
	]);
	const { albums, songs } = pickRotation(
		rows.flatMap((row) =>
			row.playedAt ? [{ ...row, playedAt: row.playedAt }] : [],
		),
	);
	return {
		albums: albums.map(({ latest, month }) => {
			const named = {
				title: latest.albumTitle ?? "",
				artistName: latest.artistName,
			};
			const kept = library.find(
				(row) => row.albumId && isSameAlbum(row, named),
			);
			return {
				...named,
				provider: latest.provider,
				coverUrl: latest.coverUrl,
				albumId: latest.albumId ?? kept?.albumId ?? null,
				playCount: month,
			};
		}),
		songs: songs.map(({ latest, month }) => ({ ...latest, playCount: month })),
	};
}
