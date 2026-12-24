import type {
	ContentVisibility,
	MusicLogFormat,
	MusicLogStatus,
} from "@still/db";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { visibilitySchema } from "../lib/content-visibility";
import { albumLogoInTime } from "../lib/music/music-album-logos";
import { loadArtistDetail } from "../lib/music/music-artist";
import {
	artistAboutInTime,
	loadArtistAbout,
} from "../lib/music/music-artist-about";
import { readPopularArtists } from "../lib/music/music-artist-cards";
import { loadArtistCatalogue } from "../lib/music/music-artist-catalogue";
import {
	listArtistFavorites,
	readArtistFavorite,
	removeArtistFavorite,
	saveArtistFavorite,
} from "../lib/music/music-artist-favorites";
import {
	parseMusicSlice,
	readMusicCatalogue,
} from "../lib/music/music-catalogue";
import { loadArtistEvents } from "../lib/music/music-events";
import {
	gateClips,
	gateVideos,
	readExplicitAccess,
} from "../lib/music/music-explicit";
import { parseMusicFacet, readMusicFacet } from "../lib/music/music-facets";
import { readMusicForYou } from "../lib/music/music-for-you";
import { parseGenreFamily } from "../lib/music/music-genres";
import {
	addSavedAlbum,
	deleteMusicLog,
	isAlbumSaved,
	type MusicDiaryKind,
	type MusicLogPatch,
	type MusicTarget,
	readAlbumStates,
	readDefaultVisibility,
	readMusicCommunity,
	readMusicDiary,
	readMusicLog,
	readMusicNotes,
	readSavedAlbums,
	readSongLogs,
	readTrackLogs,
	removeSavedAlbum,
	saveMusicLog,
} from "../lib/music/music-logs";
import { isMbid, isMusicId } from "../lib/music/music-map";
import { readPlayingSongLog } from "../lib/music/music-playing-song";
import { readRotation } from "../lib/music/music-plays";
import {
	loadAlbumPreviews,
	loadSongPreview,
} from "../lib/music/music-previews";
import {
	ensureAlbum,
	ensureSong,
	loadAlbumDetail,
} from "../lib/music/music-repository";
import {
	albumCardFromRow,
	parseMusicSearchKind,
	searchMusic,
} from "../lib/music/music-search";
import { MusicSourceError } from "../lib/music/music-sources";
import {
	clearSyncedFavorite,
	readAlbumLibrary,
	readArtistSongs,
	readSyncedSongs,
} from "../lib/music/music-synced-favorites";
import { loadTopSongs } from "../lib/music/music-top-songs";
import { hit } from "../lib/rate-limit";
import {
	assertEmailVerified,
	EmailVerificationRequiredError,
	emailVerificationRequiredBody,
	isPublicContentVisibility,
} from "../lib/require-verified-email";
import { routeBody } from "../lib/route-body";

const PAGE_MAX = 48;
const NOTES_PAGE = 12;
const HERO_ALBUMS = 12;
const STATUSES: readonly MusicLogStatus[] = ["rotation", "listened", "shelved"];
const DAY_MS = 24 * 60 * 60 * 1000;

function pageOf(query: { offset?: string; limit?: string }, fallback: number) {
	const read = (raw: string | undefined, max: number, other: number) => {
		const value = Number(raw);
		return Number.isInteger(value) && value >= 0 ? Math.min(value, max) : other;
	};
	return {
		offset: read(query.offset, 100_000, 0),
		limit: Math.max(1, read(query.limit, PAGE_MAX, fallback)),
	};
}

function callerKey(user: { id: string } | null, request: Request): string {
	return (
		user?.id ??
		request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
		"unknown"
	);
}

const targetFields = {
	albumId: t.Optional(t.String()),
	songId: t.Optional(t.String()),
};

function readTarget(raw: {
	albumId?: string;
	songId?: string;
}): MusicTarget | null {
	if (isMusicId(raw.albumId) && !raw.songId) return { albumId: raw.albumId };
	if (isMusicId(raw.songId) && !raw.albumId) return { songId: raw.songId };
	return null;
}

/** The album or song as it is stored, whose id can differ from the one asked for. */
async function storedTarget(target: MusicTarget): Promise<MusicTarget | null> {
	if ("albumId" in target) {
		const album = await ensureAlbum(target.albumId);
		return album && { albumId: album.mbid };
	}
	const song = await ensureSong(target.songId);
	return song && { songId: song.mbid };
}

type LogBody = {
	albumId?: string;
	songId?: string;
	status?: MusicLogStatus;
	format?: MusicLogFormat | null;
	rating?: number | null;
	liked?: boolean;
	note?: string | null;
	visibility?: ContentVisibility;
	listenedAt?: string;
};

/** Library songs sent for one artist page. */
const ARTIST_SONGS = 60;

export const musicRoute = new Elysia({ prefix: "/api/music", tags: ["music"] })
	.use(context)
	.onError(({ error, set }) => {
		// Outside catalogues go down often. Say so instead of a bare 500.
		if (error instanceof MusicSourceError) {
			console.warn("[music] source unavailable", error.message);
			set.status = 503;
			return { error: "Couldn't reach the music catalogue. Try again." };
		}
	})
	.get("/catalogue", async ({ query }) =>
		readMusicCatalogue({
			slice: parseMusicSlice(query.sort),
			genre: parseGenreFamily(query.genre),
			...pageOf(query, PAGE_MAX),
		}),
	)
	.get("/for-you", async ({ query, user }) =>
		readMusicForYou(user?.id ?? null, pageOf(query, HERO_ALBUMS).limit),
	)
	.get("/search", async ({ query, user, request, status }) => {
		const isAllowed = hit(`music:search:${callerKey(user, request)}`, {
			limit: 120,
			windowMs: 60_000,
		}).ok;
		if (!isAllowed) return status(429, "Slow down");
		return searchMusic(
			String(query.q ?? ""),
			parseMusicSearchKind(query.kind),
			query.stage === "first" ? "first" : "whole",
		);
	})
	.get("/facet", async ({ query, user, request, status }) => {
		const facet = parseMusicFacet(query);
		if (!facet) return status(400, "Choose a genre or a label");
		const isAllowed = hit(`music:search:${callerKey(user, request)}`, {
			limit: 60,
			windowMs: 60_000,
		}).ok;
		if (!isAllowed) return status(429, "Slow down");
		return readMusicFacet(facet);
	})
	.get("/albums/:id", async ({ params, user, status }) => {
		if (!isMusicId(params.id)) return status(404, "Album not found");
		const detail = await loadAlbumDetail(params.id);
		if (!detail) return status(404, "Album not found");
		const id = detail.album.mbid;
		const target = { albumId: id };
		const [community, log, isSaved, trackLogs, synced, libraryOn, logo] =
			await Promise.all([
				readMusicCommunity(target),
				user ? readMusicLog(user.id, target) : null,
				user ? isAlbumSaved(user.id, id) : false,
				user ? readTrackLogs(user.id, id) : [],
				user
					? readSyncedSongs(
							user.id,
							detail.tracks.map(({ songId, title, artistName }) => ({
								songId,
								title,
								artistName: artistName ?? detail.album.artistName,
							})),
						)
					: null,
				user
					? readAlbumLibrary(user.id, {
							id: id,
							title: detail.album.title,
							artistName: detail.album.artistName,
						})
					: null,
				albumLogoInTime(id),
			]);
		const { album } = detail;
		return {
			album: {
				...albumCardFromRow(album),
				artists: album.artists,
				secondaryTypes: album.secondaryTypes,
				label: album.label,
				links: album.links,
				trackCount: album.trackCount,
				durationMs: album.durationMs,
				logo,
			},
			tracks: detail.tracks,
			tracksFailed: detail.tracksFailed,
			community,
			viewer: {
				log,
				isSaved,
				trackLogs,
				libraryOn,
				syncedFavorites: synced?.favorites ?? [],
				librarySongs: synced?.library ?? [],
			},
		};
	})
	.get("/albums/:id/previews", async ({ params, user, status }) => {
		if (!isMusicId(params.id)) return status(404, "Album not found");
		// Loads the tracks too: a preview can be played before the album is opened.
		const detail = await loadAlbumDetail(params.id);
		if (!detail) return status(404, "Album not found");
		if (detail.tracksFailed) return status(503, "Tracks not available");
		const { mbid, title, artistName, links } = detail.album;
		const [previews, access] = await Promise.all([
			loadAlbumPreviews({ id: mbid, title, artistName, links }, detail.tracks),
			readExplicitAccess(user?.id),
		]);
		return gateClips(previews, access);
	})
	.get("/songs/:id", async ({ params, user, status }) => {
		if (!isMusicId(params.id)) return status(404, "Song not found");
		const song = await ensureSong(params.id);
		if (!song) return status(404, "Song not found");
		const target = { songId: song.mbid };
		const [album, community, log, synced] = await Promise.all([
			song.albumMbid ? ensureAlbum(song.albumMbid) : null,
			readMusicCommunity(target),
			user ? readMusicLog(user.id, target) : null,
			user
				? readSyncedSongs(user.id, [
						{
							songId: song.mbid,
							title: song.title,
							artistName: song.artistName,
						},
					])
				: null,
		]);
		return {
			song: {
				id: song.mbid,
				title: song.title,
				artistName: song.artistName,
				artistId: song.artistMbid,
				lengthMs: song.lengthMs,
			},
			album: album ? albumCardFromRow(album) : null,
			community,
			viewer: {
				log,
				isSyncedFavorite: Boolean(synced?.favorites.length),
				libraryOn: synced?.library[0]?.provider ?? null,
			},
		};
	})
	.delete("/songs/:id/synced-favorite", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		if (!hit(`music:log:${user.id}`, { limit: 90, windowMs: 60_000 }).ok) {
			return status(429, "Slow down");
		}
		if (!isMusicId(params.id)) return status(404, "Song not found");
		const song = await ensureSong(params.id);
		if (!song) return status(404, "Song not found");
		await clearSyncedFavorite(user.id, song);
		return { ok: true };
	})
	.get("/songs/:id/previews", async ({ params, user, status }) => {
		if (!isMusicId(params.id)) return status(404, "Song not found");
		const song = await ensureSong(params.id);
		if (!song) return status(404, "Song not found");
		const [previews, access] = await Promise.all([
			loadSongPreview({
				id: song.mbid,
				title: song.title,
				artistName: song.artistName,
			}),
			readExplicitAccess(user?.id),
		]);
		return gateClips(previews, access);
	})
	.get("/artists/popular", () => readPopularArtists())
	.get("/artists/:id", async ({ params, status }) => {
		if (!isMbid(params.id)) return status(404, "Artist not found");
		const [artist, about] = await Promise.all([
			loadArtistDetail(params.id),
			artistAboutInTime(params.id),
		]);
		return artist ? { ...artist, about } : status(404, "Artist not found");
	})
	.get("/artists/:id/about", async ({ params, user, request, status }) => {
		if (!isMbid(params.id)) return status(404, "Artist not found");
		const isAllowed = hit(`music:about:${callerKey(user, request)}`, {
			limit: 30,
			windowMs: 60_000,
		}).ok;
		if (!isAllowed) return status(429, "Slow down");
		return loadArtistAbout(params.id);
	})
	.get("/artists/:id/catalogue", async ({ params, user, request, status }) => {
		if (!isMbid(params.id)) return status(404, "Artist not found");
		const isAllowed = hit(
			`music:artist-catalogue:${callerKey(user, request)}`,
			{
				limit: 30,
				windowMs: 60_000,
			},
		).ok;
		if (!isAllowed) return status(429, "Slow down");
		const [catalogue, access] = await Promise.all([
			loadArtistCatalogue(params.id),
			readExplicitAccess(user?.id),
		]);
		return catalogue
			? gateVideos(catalogue, access)
			: status(404, "Artist not found");
	})
	.get("/artists/:id/top-songs", async ({ params, user, request, status }) => {
		if (!isMbid(params.id)) return status(404, "Artist not found");
		const isAllowed = hit(`music:top-songs:${callerKey(user, request)}`, {
			limit: 30,
			windowMs: 60_000,
		}).ok;
		if (!isAllowed) return status(429, "Slow down");
		const songs = await loadTopSongs(params.id);
		const [trackLogs, synced] = user
			? await Promise.all([
					readSongLogs(
						user.id,
						songs.map(({ id }) => id),
					),
					readSyncedSongs(
						user.id,
						songs.map(({ id, title, artistName }) => ({
							songId: id,
							title,
							artistName,
						})),
					),
				])
			: [[], null];
		return {
			songs,
			viewer: {
				trackLogs,
				syncedFavorites: synced?.favorites ?? [],
				librarySongs: synced?.library ?? [],
			},
		};
	})
	.get("/artists/:id/events", async ({ params, user, request, status }) => {
		if (!isMbid(params.id)) return status(404, "Artist not found");
		const isAllowed = hit(`music:events:${callerKey(user, request)}`, {
			limit: 30,
			windowMs: 60_000,
		}).ok;
		if (!isAllowed) return status(429, "Slow down");
		return loadArtistEvents(params.id);
	})
	.get("/notes", async ({ query, user, status }) => {
		const target = readTarget(query);
		if (!target) return status(400, "Choose an album or a song");
		return readMusicNotes(target, user?.id ?? null, pageOf(query, NOTES_PAGE));
	})
	.get("/me/diary", async ({ query, user, status }) => {
		if (!user) return status(401, "Sign in");
		const kind: MusicDiaryKind =
			query.kind === "albums" || query.kind === "songs" ? query.kind : "all";
		return readMusicDiary({
			userId: user.id,
			viewerId: user.id,
			kind,
			status: STATUSES.find((entry) => entry === query.status) ?? null,
			onlyLiked: query.liked === "1",
			...pageOf(query, PAGE_MAX),
		});
	})
	.get("/me/rotation", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return readRotation(user.id);
	})
	.get("/me/saved", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return { albums: await readSavedAlbums(user.id) };
	})
	.get("/me/states", async ({ query, user, status }) => {
		if (!user) return status(401, "Sign in");
		const ids = String(query.ids ?? "")
			.split(",")
			.filter(isMusicId)
			.slice(0, PAGE_MAX);
		return readAlbumStates(user.id, ids);
	})
	.get("/me/song-log", async ({ query, user, status }) => {
		if (!user) return status(401, "Sign in");
		const title = String(query.title ?? "").slice(0, 300);
		const artistName = String(query.artist ?? "").slice(0, 300);
		const known =
			title && artistName
				? await readPlayingSongLog(user.id, { title, artistName })
				: null;
		const synced =
			title && artistName
				? await readSyncedSongs(user.id, [{ songId: "", title, artistName }])
				: null;
		return {
			...(known ?? { song: null, log: null }),
			synced: {
				isFavorite: Boolean(synced?.favorites.length),
				libraryOn: synced?.library[0]?.provider ?? null,
			},
		};
	})
	.get("/me/artists", async ({ user, status }) =>
		user ? listArtistFavorites(user.id) : status(401, "Sign in"),
	)
	.get("/me/artists/:id/favorite", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		return readArtistFavorite(user.id, params.id);
	})
	.put(
		"/me/artists/:id/favorite",
		async ({ params, body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isMbid(params.id)) return status(404, "Artist not found");
			if (!hit(`music:artist:${user.id}`, { limit: 60, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const state = await saveArtistFavorite(
				user.id,
				params.id,
				body.alertsEnabled,
			);
			return state ?? status(404, "Artist not found");
		},
		{ body: t.Object({ alertsEnabled: t.Boolean() }) },
	)
	.delete("/me/artists/:id/favorite", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		return removeArtistFavorite(user.id, params.id);
	})
	.get("/me/artists/:id/songs", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		const artist = isMbid(params.id) ? await loadArtistDetail(params.id) : null;
		if (!artist) return status(404, "Artist not found");
		const songs = await readArtistSongs(user.id, artist.name);
		return {
			count: songs.length,
			favorites: songs.filter(({ isFavorite }) => isFavorite).length,
			songs: songs.slice(0, ARTIST_SONGS),
		};
	})
	.put(
		"/logs",
		async ({ body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!hit(`music:log:${user.id}`, { limit: 90, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const { albumId, songId, listenedAt, note, ...fields } =
				routeBody<LogBody>(rawBody);
			const target = readTarget({ albumId, songId });
			if (!target) return status(400, "Choose an album or a song");
			const date = listenedAt ? new Date(listenedAt) : undefined;
			// A day of slack, because the date is picked in the person's own time zone.
			if (date && !(date.getTime() <= Date.now() + DAY_MS)) {
				return status(400, "Pick a date that isn't in the future");
			}
			const fallback = await readDefaultVisibility(user.id);
			if (isPublicContentVisibility(fields.visibility ?? fallback)) {
				try {
					assertEmailVerified(user);
				} catch (error) {
					if (error instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw error;
				}
			}
			const stored = await storedTarget(target);
			if (!stored) return status(404, "Not found");
			const patch: MusicLogPatch = {
				...fields,
				...(date ? { listenedAt: date } : {}),
				...(note === undefined ? {} : { note: note?.trim() || null }),
			};
			return { log: await saveMusicLog(user.id, stored, patch, fallback) };
		},
		{
			body: t.Object({
				...targetFields,
				status: t.Optional(
					t.Union([
						t.Literal("rotation"),
						t.Literal("listened"),
						t.Literal("shelved"),
					]),
				),
				format: t.Optional(
					t.Union([
						t.Null(),
						t.Literal("streaming"),
						t.Literal("vinyl"),
						t.Literal("cd"),
						t.Literal("cassette"),
						t.Literal("live"),
					]),
				),
				rating: t.Optional(
					t.Union([t.Null(), t.Integer({ minimum: 0, maximum: 100 })]),
				),
				liked: t.Optional(t.Boolean()),
				note: t.Optional(t.Union([t.Null(), t.String({ maxLength: 2000 })])),
				visibility: t.Optional(visibilitySchema),
				listenedAt: t.Optional(t.String()),
			}),
		},
	)
	.delete("/logs/:id", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		const isRemoved = await deleteMusicLog(user.id, params.id);
		return isRemoved ? { ok: true } : status(404, "Not found");
	})
	.put("/saved/:albumId", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		if (!hit(`music:save:${user.id}`, { limit: 60, windowMs: 60_000 }).ok) {
			return status(429, "Slow down");
		}
		const album = isMusicId(params.albumId)
			? await ensureAlbum(params.albumId)
			: null;
		if (!album) return status(404, "Album not found");
		await addSavedAlbum(user.id, album.mbid);
		return { ok: true };
	})
	.delete("/saved/:albumId", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		await removeSavedAlbum(user.id, params.albumId);
		return { ok: true };
	});
