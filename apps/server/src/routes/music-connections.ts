import type { MusicProvider } from "@still/db";
import { Elysia, type Static, t } from "elysia";
import { freshContext } from "../context";
import { webAppOriginForSteamConnect } from "../lib/game-steam-openid";
import {
	clearedConnectCookie,
	connectCookie,
	createConnectState,
	isConnectStateValid,
} from "../lib/music/connect-state";
import {
	disconnect,
	importFromCider,
	isProviderConfigured,
	listConnections,
	matchLibraryAlbum,
	readLibrary,
	saveConnection,
	setShowListening,
	syncConnection,
} from "../lib/music/music-connections";
import {
	addLibrarySongs,
	finishLibrarySongs,
	readLibrarySongs,
	setLibraryFavorite,
} from "../lib/music/music-library-songs";
import { recordCiderPlay } from "../lib/music/music-plays";
import { MusicSourceError } from "../lib/music/music-sources";
import { appleDeveloperToken } from "../lib/music/provider-apple";
import {
	lastfmAuthorizeUrl,
	readLastfmAccount,
} from "../lib/music/provider-lastfm";
import { readListenBrainzAccount } from "../lib/music/provider-listenbrainz";
import {
	exchangeSpotifyCode,
	fetchSpotifyName,
	spotifyAuthorizeUrl,
} from "../lib/music/provider-spotify";
import {
	CIDER_ALBUMS_LIMIT,
	httpsUrl,
	parseMusicProvider,
	RECENT_LIMIT,
	ReconnectNeededError,
	SONGS_LIMIT,
	SONGS_PART,
} from "../lib/music/provider-types";
import { hit } from "../lib/rate-limit";
import { routeBody } from "../lib/route-body";

const SETTINGS_PATH = "/me/settings/connections";
/** Apple's user token lasts six months and can't be renewed from the server. */
const APPLE_TOKEN_LIFE_MS = 180 * 24 * 60 * 60 * 1000;

/** `musicError` holds a code; Settings has the words. */
function backToSettings(origin: string, params: Record<string, string>) {
	const url = new URL(SETTINGS_PATH, origin);
	url.search = new URLSearchParams(params).toString();
	return new Response(null, {
		status: 302,
		headers: { Location: url.href, "Set-Cookie": clearedConnectCookie() },
	});
}

/** Spotify returns to 127.0.0.1 in development, where the session cookie isn't. */
function loopbackHop(request: Request, origin: string): Response | null {
	const host =
		request.headers.get("x-forwarded-host") ?? request.headers.get("host");
	const target = new URL(origin);
	if (!host?.startsWith("127.0.0.1") || target.hostname !== "localhost")
		return null;
	const from = new URL(request.url);
	return new Response(null, {
		status: 302,
		headers: { Location: `${target.origin}${from.pathname}${from.search}` },
	});
}

const canConnect = (userId: string) =>
	hit(`music:connect:${userId}`, { limit: 10, windowMs: 10 * 60_000 }).ok;
const canSync = (userId: string) =>
	hit(`music:sync:${userId}`, { limit: 12, windowMs: 60 * 60_000 }).ok;

const text = (maxLength: number) => t.String({ maxLength });
const maybeText = (maxLength: number) =>
	t.Optional(t.Union([text(maxLength), t.Null()]));

const songFields = {
	title: t.String({ minLength: 1, maxLength: 500 }),
	artistName: text(500),
	albumTitle: maybeText(500),
	coverUrl: maybeText(1000),
	url: maybeText(1000),
};

/** Sent by the person's own browser, so every field is checked and capped. */
const ciderImport = t.Object({
	albums: t.Array(
		t.Object({
			externalId: t.String({ minLength: 1, maxLength: 200 }),
			title: t.String({ minLength: 1, maxLength: 500 }),
			artistName: text(500),
			coverUrl: maybeText(1000),
			url: maybeText(1000),
		}),
		{ maxItems: CIDER_ALBUMS_LIMIT },
	),
	recent: t.Array(t.Object(songFields), { maxItems: RECENT_LIMIT }),
});

const songsBody = t.Object({
	from: t.Integer({ minimum: 0, maximum: SONGS_LIMIT }),
	songs: t.Array(
		t.Object({
			externalId: t.String({ minLength: 1, maxLength: 200 }),
			...songFields,
			isFavorite: t.Optional(t.Boolean()),
		}),
		{ maxItems: SONGS_PART },
	),
});
const songsEndBody = t.Object({
	externalIds: t.Array(t.String({ minLength: 1, maxLength: 200 }), {
		minItems: 1,
		maxItems: SONGS_LIMIT,
	}),
});
const canSendSongs = (userId: string) =>
	hit(`music:songs:${userId}`, { limit: 150, windowMs: 60 * 60_000 }).ok;

const playBody = t.Object(songFields);
const favoriteBody = t.Object({ ...songFields, isFavorite: t.Boolean() });
const SONGS_PAGE = 60;

/** Connecting worked even if the first import didn't; it can be run again. */
async function firstSync(userId: string, provider: MusicProvider) {
	try {
		await syncConnection(userId, provider);
	} catch (error) {
		console.warn(`[music] first ${provider} sync failed`, error);
	}
}

export const musicConnectionsRoute = new Elysia({
	prefix: "/api/music",
	tags: ["music"],
})
	.use(freshContext)
	.get("/connections", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return { connections: await listConnections(user.id) };
	})
	.get("/connect/:provider", async ({ params, user, request, status }) => {
		if (!user) return status(401, "Sign in");
		const provider = parseMusicProvider(params.provider);
		const isRedirect = provider === "spotify" || provider === "lastfm";
		if (!isRedirect || !isProviderConfigured(provider)) {
			return status(404, "Not available");
		}
		if (!canConnect(user.id)) return status(429, "Slow down");
		const origin = webAppOriginForSteamConnect(request);
		const state = createConnectState();
		const callback = new URL("/api/music/connect/lastfm/callback", origin);
		callback.searchParams.set("state", state);
		return new Response(null, {
			status: 302,
			headers: {
				Location:
					provider === "spotify"
						? spotifyAuthorizeUrl(origin, state)
						: lastfmAuthorizeUrl(callback.href),
				"Set-Cookie": connectCookie(provider, user.id, state),
			},
		});
	})
	.get(
		"/connect/:provider/callback",
		async ({ params, query, user, request, status }) => {
			const provider = parseMusicProvider(params.provider);
			if (provider !== "spotify" && provider !== "lastfm") {
				return status(404, "Not found");
			}
			const origin = webAppOriginForSteamConnect(request);
			const hop = loopbackHop(request, origin);
			if (hop) return hop;
			if (!user) return status(401, "Sign in");
			const fail = (code: string) =>
				backToSettings(origin, { musicError: code, service: provider });
			const isValid = isConnectStateValid({
				cookieHeader: request.headers.get("cookie"),
				provider,
				userId: user.id,
				state: query.state,
			});
			if (!isValid) return fail("expired");
			const proof = provider === "spotify" ? query.code : query.token;
			if (typeof proof !== "string" || !proof) return fail("cancelled");
			try {
				if (provider === "spotify") {
					const tokens = await exchangeSpotifyCode(origin, proof);
					const accountName = await fetchSpotifyName(tokens.accessToken);
					await saveConnection({
						userId: user.id,
						provider,
						accountName,
						tokens,
					});
				} else {
					const accountName = await readLastfmAccount(proof);
					await saveConnection({
						userId: user.id,
						provider,
						accountName,
						tokens: null,
					});
				}
			} catch (error) {
				console.error(`[music] ${provider} connect failed`, error);
				// Spotify answers 403 to people outside a new app's list of five.
				const isRefused =
					error instanceof MusicSourceError && error.status === 403;
				if (!isRefused) return fail("failed");
				return fail(
					/premium/i.test(error.message) ? "needs-premium" : "not-allowed",
				);
			}
			await firstSync(user.id, provider);
			return backToSettings(origin, { music: provider });
		},
	)
	.get("/apple/developer-token", ({ user, request, status }) => {
		if (!user) return status(401, "Sign in");
		if (!isProviderConfigured("apple")) return status(404, "Not available");
		if (!canConnect(user.id)) return status(429, "Slow down");
		return { token: appleDeveloperToken(webAppOriginForSteamConnect(request)) };
	})
	.post(
		"/connect/apple",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isProviderConfigured("apple")) return status(404, "Not available");
			if (!canConnect(user.id)) return status(429, "Slow down");
			const { userToken } = routeBody<{ userToken: string }>(body);
			await saveConnection({
				userId: user.id,
				provider: "apple",
				accountName: null,
				tokens: {
					accessToken: userToken,
					refreshToken: null,
					expiresAt: new Date(Date.now() + APPLE_TOKEN_LIFE_MS),
				},
			});
			await firstSync(user.id, "apple");
			return { ok: true };
		},
		{
			body: t.Object({
				userToken: t.String({ minLength: 10, maxLength: 4000 }),
			}),
		},
	)
	.post(
		"/connect/listenbrainz",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!canConnect(user.id)) return status(429, "Slow down");
			const { token } = routeBody<{ token: string }>(body);
			let accountName: string | null;
			try {
				accountName = await readListenBrainzAccount(token.trim());
			} catch (error) {
				console.warn("[music] ListenBrainz token check failed", error);
				return status(503, {
					error: "Couldn't reach ListenBrainz. Try again.",
				});
			}
			if (!accountName) {
				return status(400, {
					error:
						"ListenBrainz didn't accept that token. Copy it again from your settings.",
				});
			}
			await saveConnection({
				userId: user.id,
				provider: "listenbrainz",
				accountName,
				tokens: null,
			});
			await firstSync(user.id, "listenbrainz");
			return { ok: true };
		},
		{ body: t.Object({ token: t.String({ minLength: 10, maxLength: 200 }) }) },
	)
	.put(
		"/connections/cider/import",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!canSync(user.id)) {
				return status(429, {
					error: "You've updated a lot this hour. Try again later.",
				});
			}
			const input = routeBody<Static<typeof ciderImport>>(body);
			return importFromCider(
				user.id,
				input.albums.map((entry) => ({
					externalId: entry.externalId,
					title: entry.title,
					artistName: entry.artistName,
					coverUrl: httpsUrl(entry.coverUrl),
					url: httpsUrl(entry.url),
					playCount: null,
					addedAt: null,
					albumMbid: null,
				})),
				input.recent.map((entry) => ({
					title: entry.title,
					artistName: entry.artistName,
					albumTitle: entry.albumTitle ?? null,
					coverUrl: httpsUrl(entry.coverUrl),
					url: httpsUrl(entry.url),
					playedAt: null,
					albumMbid: null,
				})),
			);
		},
		{ body: ciderImport },
	)
	.patch(
		"/connections/:provider",
		async ({ params, body, user, status }) => {
			if (!user) return status(401, "Sign in");
			const provider = parseMusicProvider(params.provider);
			if (!provider) return status(404, "Not found");
			const { showListening } = routeBody<{ showListening: boolean }>(body);
			await setShowListening(user.id, provider, showListening);
			return { ok: true };
		},
		{ body: t.Object({ showListening: t.Boolean() }) },
	)
	.delete("/connections/:provider", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		const provider = parseMusicProvider(params.provider);
		if (!provider) return status(404, "Not found");
		await disconnect(user.id, provider);
		return { ok: true };
	})
	.post("/connections/:provider/sync", async ({ params, user, status }) => {
		if (!user) return status(401, "Sign in");
		const provider = parseMusicProvider(params.provider);
		if (!provider) return status(404, "Not found");
		if (!canSync(user.id)) {
			return status(429, {
				error: "You've updated a lot this hour. Try again later.",
			});
		}
		try {
			const result = await syncConnection(user.id, provider);
			return result ?? status(404, "Not connected");
		} catch (error) {
			if (error instanceof ReconnectNeededError) {
				return status(409, {
					error: "Your sign-in expired. Reconnect the service.",
				});
			}
			console.warn(`[music] ${provider} sync failed`, error);
			const cause = error instanceof MusicSourceError ? error.status : null;
			if (cause === 429) {
				return status(429, { error: "The service is busy. Try again later." });
			}
			if (cause === 403) {
				return status(403, {
					error: "The service doesn't allow this account yet.",
				});
			}
			return status(503, { error: "Couldn't reach the service. Try again." });
		}
	})
	.get("/me/library", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return readLibrary(user.id);
	})
	.get("/me/library/songs", async ({ query, user, status }) => {
		if (!user) return status(401, "Sign in");
		const offset = Number(query.offset ?? 0);
		return readLibrarySongs({
			userId: user.id,
			provider: parseMusicProvider(query.provider ?? ""),
			onlyFavorites: query.favorites === "1",
			offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
			limit: SONGS_PAGE,
		});
	})
	.put(
		"/connections/cider/favorite",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!hit(`music:fav:${user.id}`, { limit: 60, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const input = routeBody<Static<typeof favoriteBody>>(body);
			await setLibraryFavorite(
				user.id,
				"cider",
				{
					title: input.title,
					artistName: input.artistName,
					albumTitle: input.albumTitle ?? null,
					coverUrl: httpsUrl(input.coverUrl),
					url: httpsUrl(input.url),
				},
				input.isFavorite,
			);
			return { ok: true };
		},
		{ body: favoriteBody },
	)
	.put(
		"/connections/cider/songs",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!canSendSongs(user.id)) return status(429, "Slow down");
			const input = routeBody<Static<typeof songsBody>>(body);
			const songs = input.songs.map((entry) => ({
				externalId: entry.externalId,
				title: entry.title,
				artistName: entry.artistName,
				albumTitle: entry.albumTitle ?? null,
				coverUrl: httpsUrl(entry.coverUrl),
				url: httpsUrl(entry.url),
				isFavorite: entry.isFavorite,
			}));
			await addLibrarySongs(user.id, "cider", songs, input.from);
			return { ok: true };
		},
		{ body: songsBody },
	)
	.put(
		"/connections/cider/songs/end",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!canSendSongs(user.id)) return status(429, "Slow down");
			const input = routeBody<Static<typeof songsEndBody>>(body);
			await finishLibrarySongs(user.id, "cider", input.externalIds);
			return { ok: true };
		},
		{ body: songsEndBody },
	)
	.post(
		"/connections/cider/play",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!hit(`music:play:${user.id}`, { limit: 20, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const input = routeBody<Static<typeof playBody>>(body);
			const isConnected = await recordCiderPlay(user.id, {
				title: input.title,
				artistName: input.artistName,
				albumTitle: input.albumTitle ?? null,
				coverUrl: httpsUrl(input.coverUrl),
				url: httpsUrl(input.url),
				playedAt: new Date(),
				albumMbid: null,
			});
			return { isConnected };
		},
		{ body: playBody },
	)
	.post(
		"/me/library/match",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!hit(`music:match:${user.id}`, { limit: 30, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const input = routeBody<{ provider: string; externalId: string }>(body);
			const provider = parseMusicProvider(input.provider);
			if (!provider) return status(404, "Not found");
			try {
				return {
					albumId: await matchLibraryAlbum(user.id, provider, input.externalId),
				};
			} catch (error) {
				console.warn("[music] library match failed", error);
				return status(503, {
					error: "Couldn't reach the music catalogue. Try again.",
				});
			}
		},
		{
			body: t.Object({
				provider: t.String(),
				externalId: t.String({ minLength: 1, maxLength: 600 }),
			}),
		},
	);
