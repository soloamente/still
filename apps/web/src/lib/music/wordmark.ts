/**
 * Logos and signatures come in any ink on any background. This looks at a small
 * copy of one and says how it can stand where a name stood.
 */
export type WordmarkLook =
	/** One ink on nothing: takes the page's own text colour. */
	| "ink"
	/** Several colours, light or dark overall: shown as it is. */
	| "light-art"
	| "dark-art";

const SOLID = 128;
/** Fuller than this is a badge or a photo, not lettering. */
const MAX_COVERAGE = 0.72;
/** Tightly cropped letters touch the edge; a background covers all of it. */
const MAX_SOLID_EDGE = 0.85;
const MIN_COVERAGE = 0.01;
/** How far tones may spread before a single colour would hide the drawing. */
const MAX_INK_SPREAD = 34;
const LIGHT_FROM = 128;

export function wordmarkLook(
	pixels: ArrayLike<number>,
	width: number,
	height: number,
): WordmarkLook | null {
	let edge = 0;
	let solidEdge = 0;
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (x > 0 && y > 0 && x < width - 1 && y < height - 1) continue;
			edge += 1;
			if ((pixels[(y * width + x) * 4 + 3] ?? 0) >= SOLID) solidEdge += 1;
		}
	}
	if (solidEdge / edge > MAX_SOLID_EDGE) return null;

	const tones: number[] = [];
	for (let at = 0; at < width * height * 4; at += 4) {
		if ((pixels[at + 3] ?? 0) < SOLID) continue;
		tones.push(
			0.2126 * (pixels[at] ?? 0) +
				0.7152 * (pixels[at + 1] ?? 0) +
				0.0722 * (pixels[at + 2] ?? 0),
		);
	}
	const coverage = tones.length / (width * height);
	if (coverage < MIN_COVERAGE || coverage > MAX_COVERAGE) return null;

	const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
	const spread = Math.sqrt(
		tones.reduce((sum, tone) => sum + (tone - mean) ** 2, 0) / tones.length,
	);
	if (spread <= MAX_INK_SPREAD) return "ink";
	return mean >= LIGHT_FROM ? "light-art" : "dark-art";
}
