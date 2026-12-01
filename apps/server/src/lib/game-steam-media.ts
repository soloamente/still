/** Trailers, gameplay clips and screenshots for one game. Mirrored in web `game-media-credits-client.ts`. */
export type GameMediaTrailer = {
	id: string;
	name: string;
	thumbnailUrl: string;
	highlight: boolean;
	source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
};

export type GameMediaClip = { mp4Url: string; webmUrl: string | null };
export type GameMediaScreen = { thumbUrl: string; fullUrl: string };

export type GameMedia = {
	trailers: GameMediaTrailer[];
	clips: GameMediaClip[];
	screens: GameMediaScreen[];
};

/** The slice of Steam `appdetails` this mapper reads. */
export type SteamMediaPayload = {
	movies?: readonly {
		id?: number;
		name?: string | null;
		thumbnail?: string | null;
		hls_h264?: string | null;
		highlight?: boolean;
	}[];
	screenshots?: readonly { path_thumbnail?: string; path_full?: string }[];
	detailed_description?: string | null;
};

/** Only https URLs on Steam's CDN reach patrons — never echo arbitrary hosts. */
export function isSteamMediaUrl(raw: string | null | undefined): raw is string {
	if (!raw) return false;
	try {
		const url = new URL(raw);
		return (
			url.protocol === "https:" && url.hostname.endsWith(".steamstatic.com")
		);
	} catch {
		return false;
	}
}

const CLIP_URL_PATTERN =
	/https:\/\/[a-z0-9.-]+\.steamstatic\.com\/store_item_assets\/steam\/apps\/\d+\/extras\/[\w-]+\.(?:webm|mp4)(?:\?t=\d+)?/gi;

/** Steam "GIFs" are short webm/mp4 loops in the store description. Keeps clips that have an mp4. */
export function parseSteamClips(
	html: string | null | undefined,
): GameMediaClip[] {
	if (!html) return [];
	const byBase = new Map<string, { mp4?: string; webm?: string }>();
	for (const match of html.matchAll(CLIP_URL_PATTERN)) {
		const url = match[0];
		if (!isSteamMediaUrl(url)) continue;
		const base = url.replace(/\.(webm|mp4)(\?.*)?$/i, "");
		const entry = byBase.get(base) ?? {};
		if (/\.mp4(\?|$)/i.test(url)) entry.mp4 ??= url;
		else entry.webm ??= url;
		byBase.set(base, entry);
	}
	const clips: GameMediaClip[] = [];
	for (const entry of byBase.values()) {
		if (entry.mp4)
			clips.push({ mp4Url: entry.mp4, webmUrl: entry.webm ?? null });
	}
	return clips;
}

export function mapSteamMedia(payload: SteamMediaPayload): GameMedia {
	const trailers: GameMediaTrailer[] = [];
	for (const movie of payload.movies ?? []) {
		if (movie.id == null || !isSteamMediaUrl(movie.hls_h264)) continue;
		if (!isSteamMediaUrl(movie.thumbnail)) continue;
		trailers.push({
			id: String(movie.id),
			name: movie.name?.trim() || "Trailer",
			thumbnailUrl: movie.thumbnail,
			highlight: movie.highlight === true,
			source: { kind: "hls", url: movie.hls_h264 },
		});
	}
	const screens: GameMediaScreen[] = [];
	for (const shot of payload.screenshots ?? []) {
		if (
			isSteamMediaUrl(shot.path_thumbnail) &&
			isSteamMediaUrl(shot.path_full)
		) {
			screens.push({ thumbUrl: shot.path_thumbnail, fullUrl: shot.path_full });
		}
	}
	return {
		trailers,
		clips: parseSteamClips(payload.detailed_description),
		screens,
	};
}
