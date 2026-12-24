/**
 * Decides when a poster "develops" (arrives as its own colours, then sharpens).
 * Only artwork someone actually waited for does: anything already painted,
 * cached, or seen in this visit shows at once.
 */

/** A load faster than this came from the cache: no need to ease it in. */
export const POSTER_DEVELOP_MIN_WAIT_MS = 90;

export type PosterDevelopPhase = "shown" | "waiting" | "developing";

const seenPosters = new Set<string>();

export function markPosterSeen(src: string): void {
	seenPosters.add(src);
}

export function wasPosterSeen(src: string): boolean {
	return seenPosters.has(src);
}

/** The phase a poster starts in once its `<img>` is on the page. */
export function initialPosterPhase(image: {
	seen: boolean;
	complete: boolean;
	/** Above zero once the browser has started to paint it. */
	naturalWidth: number;
	/** Part of the first paint of the page: hiding it would delay that paint. */
	firstPaint: boolean;
}): PosterDevelopPhase {
	const visible = image.seen || image.complete || image.naturalWidth > 0;
	return visible || image.firstPaint ? "shown" : "waiting";
}

/** The phase after the artwork has loaded. */
export function loadedPosterPhase(
	phase: PosterDevelopPhase,
	waitedMs: number,
): PosterDevelopPhase {
	return phase === "waiting" && waitedMs >= POSTER_DEVELOP_MIN_WAIT_MS
		? "developing"
		: "shown";
}

/** Centre crop of the artwork that `object-fit: cover` would show in the frame. */
export function coverCrop(
	image: { width: number; height: number },
	frame: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
	if (frame.width <= 0 || frame.height <= 0) {
		return { x: 0, y: 0, width: image.width, height: image.height };
	}
	const scale = Math.max(
		frame.width / image.width,
		frame.height / image.height,
	);
	const width = frame.width / scale;
	const height = frame.height / scale;
	return {
		x: (image.width - width) / 2,
		y: (image.height - height) / 2,
		width,
		height,
	};
}
