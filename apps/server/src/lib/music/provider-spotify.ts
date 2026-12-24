import { env } from "@still/env/server";
import { MusicSourceError, requestJson } from "./music-sources";
import {
	httpsUrl,
	LIBRARY_LIMIT,
	type ProviderListen,
	type ProviderReader,
	type ProviderTokens,
	ReconnectNeededError,
} from "./provider-types";

const SCOPES =
	"user-library-read user-read-recently-played user-read-currently-playing";
const PAGE = 50;

export function isSpotifyConfigured(): boolean {
	return Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET);
}

/** Spotify refuses `localhost`, so local development uses the loopback address. */
export function spotifyRedirectUri(origin: string): string {
	const url = new URL("/api/music/connect/spotify/callback", origin);
	if (url.hostname === "localhost") url.hostname = "127.0.0.1";
	return url.href;
}

export function spotifyAuthorizeUrl(origin: string, state: string): string {
	const url = new URL("https://accounts.spotify.com/authorize");
	url.search = new URLSearchParams({
		client_id: env.SPOTIFY_CLIENT_ID ?? "",
		response_type: "code",
		redirect_uri: spotifyRedirectUri(origin),
		scope: SCOPES,
		state,
	}).toString();
	return url.href;
}

async function requestTokens(
	body: Record<string, string>,
): Promise<ProviderTokens> {
	const basic = Buffer.from(
		`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`,
	).toString("base64");
	const answer = (await requestJson("https://accounts.spotify.com/api/token", {
		method: "POST",
		headers: {
			Authorization: `Basic ${basic}`,
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: new URLSearchParams(body).toString(),
	})) as { access_token?: string; refresh_token?: string; expires_in?: number };
	if (!answer.access_token)
		throw new MusicSourceError("Spotify sent no token", null);
	return {
		accessToken: answer.access_token,
		refreshToken: answer.refresh_token ?? null,
		expiresAt: new Date(Date.now() + (answer.expires_in ?? 3600) * 1000),
	};
}

export function exchangeSpotifyCode(origin: string, code: string) {
	return requestTokens({
		grant_type: "authorization_code",
		code,
		redirect_uri: spotifyRedirectUri(origin),
	});
}

export async function refreshSpotify(
	refreshToken: string,
): Promise<ProviderTokens> {
	try {
		return await requestTokens({
			grant_type: "refresh_token",
			refresh_token: refreshToken,
		});
	} catch (error) {
		if (error instanceof MusicSourceError && error.status === 400) {
			throw new ReconnectNeededError("spotify");
		}
		throw error;
	}
}

const DEFAULT_PAUSE_SEC = 30;
/** Spotify's own wait can be hours when the shared quota runs out. */
let pausedUntil = 0;

export function spotifyPauseMs(retryAfter: string | null): number {
	const seconds = Number(retryAfter || Number.NaN);
	return (
		(Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_PAUSE_SEC) *
		1000
	);
}

async function spotifyGet<T>(
	path: string,
	params: Record<string, string>,
	accessToken: string,
): Promise<T | null> {
	// Limits count for the whole app, so one refusal pauses every read.
	if (Date.now() < pausedUntil) {
		throw new MusicSourceError("spotify is paused", 429);
	}
	// Nothing playing is an empty 204, which isn't JSON.
	const response = await fetch(
		`https://api.spotify.com/v1/${path}?${new URLSearchParams(params)}`,
		{
			headers: { Authorization: `Bearer ${accessToken}` },
			signal: AbortSignal.timeout(12_000),
		},
	);
	if (response.status === 204) return null;
	if (response.status === 429) {
		pausedUntil =
			Date.now() + spotifyPauseMs(response.headers.get("Retry-After"));
	}
	if (response.status === 401) throw new ReconnectNeededError("spotify");
	if (!response.ok) {
		// Spotify says here whether it's the member list or a missing Premium plan.
		const reason = (await response.text().catch(() => "")).slice(0, 300);
		throw new MusicSourceError(
			`spotify ${response.status} ${reason}`.trim(),
			response.status,
		);
	}
	return (await response.json()) as T;
}

type SpotifyAlbum = {
	id?: string;
	name?: string;
	artists?: { name?: string }[];
	images?: { url?: string }[];
	external_urls?: { spotify?: string };
};
type SpotifyTrack = {
	name?: string;
	type?: string;
	artists?: { name?: string }[];
	album?: SpotifyAlbum;
	external_urls?: { spotify?: string };
};

const names = (artists: { name?: string }[] | undefined) =>
	(artists ?? [])
		.map((artist) => artist.name)
		.filter(Boolean)
		.join(", ");

export function mapSpotifyTrack(
	track: SpotifyTrack | null | undefined,
	playedAt: Date | null,
): ProviderListen | null {
	// Podcasts come through the same field and have no artists.
	if (!track?.name || !track.artists?.length) return null;
	return {
		title: track.name,
		artistName: names(track.artists),
		albumTitle: track.album?.name ?? null,
		coverUrl: httpsUrl(track.album?.images?.[0]?.url),
		url: httpsUrl(track.external_urls?.spotify),
		playedAt,
		albumMbid: null,
	};
}

export async function fetchSpotifyName(accessToken: string): Promise<string> {
	const me = await spotifyGet<{ display_name?: string; id?: string }>(
		"me",
		{},
		accessToken,
	);
	return me?.display_name || me?.id || "Spotify";
}

export const spotifyReader: ProviderReader = {
	async library({ accessToken }) {
		const readPage = async (offset: number) => {
			const page = await spotifyGet<{
				total?: number;
				items?: { added_at?: string; album?: SpotifyAlbum }[];
			}>(
				"me/albums",
				{ limit: String(PAGE), offset: String(offset) },
				accessToken,
			);
			return { total: page?.total ?? 0, items: page?.items ?? [] };
		};
		const first = await readPage(0);
		const items = [...first.items];
		const total = Math.min(first.total, LIBRARY_LIMIT);
		for (let offset = PAGE; offset < total; offset += PAGE) {
			items.push(...(await readPage(offset)).items);
		}
		return items.flatMap(({ added_at, album }) =>
			album?.id && album.name
				? [
						{
							externalId: album.id,
							title: album.name,
							artistName: names(album.artists),
							coverUrl: httpsUrl(album.images?.[0]?.url),
							url: httpsUrl(album.external_urls?.spotify),
							playCount: null,
							addedAt: added_at ? new Date(added_at) : null,
							albumMbid: null,
						},
					]
				: [],
		);
	},
	async recent({ accessToken }) {
		const page = await spotifyGet<{
			items?: { played_at?: string; track?: SpotifyTrack }[];
		}>("me/player/recently-played", { limit: "50" }, accessToken);
		return (page?.items ?? []).flatMap(
			(item) =>
				mapSpotifyTrack(
					item.track,
					item.played_at ? new Date(item.played_at) : null,
				) ?? [],
		);
	},
	async playing({ accessToken }) {
		const now = await spotifyGet<{ is_playing?: boolean; item?: SpotifyTrack }>(
			"me/player/currently-playing",
			{},
			accessToken,
		);
		const track = mapSpotifyTrack(now?.item, null);
		return track && { ...track, isPlaying: now?.is_playing === true };
	},
};
