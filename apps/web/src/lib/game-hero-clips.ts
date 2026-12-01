export type HeroClipConditions = {
	clipCount: number;
	reducedMotion: boolean;
	softwareGpu: boolean;
	saveData: boolean;
};

/** Moving hero only when it is cheap and welcome; otherwise the still backdrop. */
export function shouldPlayHeroClips(input: HeroClipConditions): boolean {
	return (
		input.clipCount > 0 &&
		!input.reducedMotion &&
		!input.softwareGpu &&
		!input.saveData
	);
}

/** `navigator.connection.saveData` — absent in Safari/Firefox (treated as false). */
export function readSaveData(): boolean {
	if (typeof navigator === "undefined") return false;
	return (
		(navigator as Navigator & { connection?: { saveData?: boolean } })
			.connection?.saveData === true
	);
}

export type HeroSteamVideo =
	| { kind: "hls"; url: string }
	| { kind: "clip"; mp4Url: string; webmUrl: string | null };

/**
 * Steam video for a background hero: the highlighted Steam trailer (it shows
 * what the game is), else any Steam trailer, else the first gameplay clip.
 * YouTube trailers are skipped — the hero only plays Steam's own video.
 */
export function pickHeroSteamVideo(media: {
	trailers: readonly {
		highlight: boolean;
		source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
	}[];
	clips: readonly { mp4Url: string; webmUrl: string | null }[];
}): HeroSteamVideo | null {
	const steamTrailers = media.trailers.filter(
		(trailer) => trailer.source.kind === "hls",
	);
	const trailer =
		steamTrailers.find((entry) => entry.highlight) ?? steamTrailers[0];
	if (trailer?.source.kind === "hls")
		return { kind: "hls", url: trailer.source.url };
	const clip = media.clips[0];
	return clip
		? { kind: "clip", mp4Url: clip.mp4Url, webmUrl: clip.webmUrl }
		: null;
}
