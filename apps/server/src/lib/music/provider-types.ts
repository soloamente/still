import type { MusicProvider } from "@still/db";

export type ProviderAlbum = {
	externalId: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
	url: string | null;
	playCount: number | null;
	addedAt: Date | null;
	albumMbid: string | null;
};

export type ProviderListen = {
	title: string;
	artistName: string;
	albumTitle: string | null;
	coverUrl: string | null;
	url: string | null;
	playedAt: Date | null;
	albumMbid: string | null;
};

/** `isPlaying` is false while paused, for services that say so (Spotify). */
export type ProviderPlaying = ProviderListen & { isPlaying: boolean };

export type ProviderSession = {
	/** Empty for services read by account name. */
	accessToken: string;
	accountName: string;
};

export type ProviderTokens = {
	accessToken: string;
	refreshToken: string | null;
	expiresAt: Date | null;
};

export type ProviderReader = {
	/** Every play with a time since then, newest first. Not all services have it. */
	plays?(accountName: string, since: Date): Promise<ProviderListen[]>;
	library: (session: ProviderSession) => Promise<ProviderAlbum[]>;
	recent: (session: ProviderSession) => Promise<ProviderListen[]>;
	/** Missing when the service doesn't say what is playing. */
	playing?: (session: ProviderSession) => Promise<ProviderPlaying | null>;
};

export const MUSIC_PROVIDERS = [
	"spotify",
	"apple",
	"lastfm",
	"listenbrainz",
	"cider",
] as const satisfies readonly MusicProvider[];

export function parseMusicProvider(raw: unknown): MusicProvider | null {
	return MUSIC_PROVIDERS.find((provider) => provider === raw) ?? null;
}

/** The service refused the saved session. Only the person can fix it. */
export class ReconnectNeededError extends Error {
	constructor(readonly provider: MusicProvider) {
		super(`${provider} needs a new sign-in`);
		this.name = "ReconnectNeededError";
	}
}

/** Albums read per service. Enough for a real shelf, small enough for one request. */
export const LIBRARY_LIMIT = 500;
/** Cider is read on the person's own computer, so it can bring in more. */
export const CIDER_ALBUMS_LIMIT = 3_000;
export const RECENT_LIMIT = 50;
export const SONGS_LIMIT = 40_000;
/** One part, kept under the 4.5 MB a request may weigh in production. */
export const SONGS_PART = 4_000;

export function httpsUrl(value: unknown): string | null {
	return typeof value === "string" && /^https:\/\//.test(value) ? value : null;
}
