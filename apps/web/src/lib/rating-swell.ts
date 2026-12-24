/**
 * The swell that runs back through the rating track when the score lands on 10:
 * the thumb hits the end, and the push travels to zero as one bulge in the pill.
 */

export const RATING_SWELL_MS = 620;

export interface RatingSwellTrack {
	width: number;
	height: number;
}

interface RatingSwellFrame {
	/** Middle of the bulge, from the left end of the track. */
	crest: number;
	/** How far the bulge stands out above and below the pill. */
	lift: number;
	/** Where the colour has got to. It runs just ahead of the bulge. */
	colorFrom: number;
}

/** Half-width of the bulge. */
function spread({ width, height }: RatingSwellTrack): number {
	return Math.min(height * 0.95, width * 0.16);
}

/** How strongly the bulge is felt at `x`, 0 to 1. */
export function ratingSwellAt(
	x: number,
	crest: number,
	track: RatingSwellTrack,
): number {
	return Math.exp(-(((x - crest) / spread(track)) ** 2));
}

/** The swell at `progress` 0 to 1, from the thumb at the right end to zero. */
export function ratingSwellFrame(
	progress: number,
	track: RatingSwellTrack,
): RatingSwellFrame {
	const { width, height } = track;
	const reach = spread(track) * 2;
	const start = width - height / 2;
	const crest = start - progress * (start + reach);
	// Rises as the thumb hits, and loses a little on the way.
	const rise = Math.min(1, progress / 0.12);
	return {
		crest,
		lift: height * 0.17 * rise * (1 - 0.35 * progress),
		colorFrom: Math.max(0, crest - reach),
	};
}

/** Outline of the coloured pill with its bulge, in a box `pad` taller each side. */
export function ratingSwellPath(
	{ crest, lift, colorFrom }: RatingSwellFrame,
	track: RatingSwellTrack,
	pad: number,
): string {
	const { width, height } = track;
	const radius = height / 2;
	const left = colorFrom + radius;
	const right = width - radius;
	if (left >= right) return "";
	const stepCount = 48;
	const xs = Array.from(
		{ length: stepCount + 1 },
		(_, index) => left + ((right - left) * index) / stepCount,
	);
	const rise = (x: number) => lift * ratingSwellAt(x, crest, track);
	const point = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;
	const top = xs.map((x) => point(x, pad - rise(x)));
	const bottom = [...xs].reverse().map((x) => point(x, pad + height + rise(x)));
	const arc = (x: number) =>
		`A ${radius} ${(radius + rise(x)).toFixed(2)} 0 0 1`;
	return [
		`M ${top.join(" L ")}`,
		`${arc(right)} ${bottom[0]}`,
		`L ${bottom.join(" L ")}`,
		`${arc(left)} ${top[0]}`,
		"Z",
	].join(" ");
}
