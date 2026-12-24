/**
 * Two waves, one per patron, that meet in the middle of Compare taste.
 * Pure timing and colour: the renderer draws whatever frame this returns.
 *
 * `front` is how far each wave has run, as a share of the half distance between
 * the portraits' rims: 1 is the moment they touch. The waves wait at `holdFront`
 * while the comparison loads, so loading is the anticipation, not a spinner.
 */
export const TASTE_WAVE = {
	holdFront: 0.42,
	/** Past 1 the fronts cross; by 4.2 each has covered the whole stage, phones included. */
	endFront: 4.2,
	travelMs: 820,
	settleMs: 1900,
	countMs: 900,
	strikeMs: 620,
	/** The ripples slow to this share of their speed, and keep going. */
	idleSpeed: 0.32,
} as const;

/** At or above this match the pattern is fully ordered; the score rarely goes higher. */
const ORDERED_PERCENT = 95;
/** At or below this it is as broken up as it gets. */
const BROKEN_PERCENT = 20;

const MIN_HUE_CHROMA = 0.16;
const HUE_BINS = 24;
/** Less of the photo than this in colour, and the photo counts as grey. */
const MIN_COLORED_SHARE = 0.04;
/** Darker or lighter than this and a wave is lost on one of the themes. */
const MIN_LIGHTNESS = 0.5;
const MAX_LIGHTNESS = 0.74;
/** RGB distance under which two waves would read as one. */
const MIN_COLOR_DISTANCE = 0.3;

/** Unit RGB. */
export type WaveRgb = [number, number, number];

export interface TasteWaveFrame {
	front: number;
	/** 0..1 light where the fronts touch. */
	strike: number;
	/** 0..1 share of the percentage that has been counted up. */
	count: number;
	/** 0..1 how fast the ripples still move. */
	speed: number;
	met: boolean;
	/** Nothing but the swell changes from here on. */
	done: boolean;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** 0 = a regular lattice where the waves cross, 1 = broken water. */
export function tasteWaveDisorder(compatibilityPercent: number): number {
	return clamp01(
		(ORDERED_PERCENT - compatibilityPercent) /
			(ORDERED_PERCENT - BROKEN_PERCENT),
	);
}

/** `sinceResultMs` is null while the comparison is still loading. */
export function tasteWaveFrameAt(sinceResultMs: number | null): TasteWaveFrame {
	const {
		holdFront,
		endFront,
		travelMs,
		settleMs,
		countMs,
		strikeMs,
		idleSpeed,
	} = TASTE_WAVE;
	if (sinceResultMs === null) {
		return {
			front: holdFront,
			strike: 0,
			count: 0,
			speed: 1,
			met: false,
			done: false,
		};
	}
	if (sinceResultMs < travelMs) {
		// Slow to leave, fast to arrive: the meeting reads as a blow.
		const t = clamp01(sinceResultMs / travelMs) ** 2.4;
		return {
			front: holdFront + (1 - holdFront) * t,
			strike: 0,
			count: 0,
			speed: 1,
			met: false,
			done: false,
		};
	}
	const after = sinceResultMs - travelMs;
	const settled = clamp01(after / settleMs);
	return {
		front: 1 + (endFront - 1) * easeOutCubic(settled),
		strike: (1 - clamp01(after / strikeMs)) ** 2,
		count: easeOutCubic(clamp01(after / countMs)),
		speed: idleSpeed + (1 - idleSpeed) * (1 - settled) ** 1.5,
		met: true,
		done: settled >= 1,
	};
}

function rgbHueAndChroma(r: number, g: number, b: number) {
	const max = Math.max(r, g, b);
	const chroma = max - Math.min(r, g, b);
	if (chroma === 0) return { hue: 0, chroma };
	let sector: number;
	if (max === r) sector = ((g - b) / chroma + 6) % 6;
	else if (max === g) sector = (b - r) / chroma + 2;
	else sector = (r - g) / chroma + 4;
	return { hue: sector * 60, chroma };
}

/**
 * The main colour of an RGBA pixel buffer: the real average of its strongest
 * hue, so a muted photo stays muted. A photo with no colour gives its grey;
 * null only when nothing in it is opaque.
 */
export function mainColorFromPixels(pixels: Uint8ClampedArray): WaveRgb | null {
	const bins = Array.from({ length: HUE_BINS }, () => ({
		weight: 0,
		count: 0,
		sum: [0, 0, 0] as WaveRgb,
	}));
	const all = { count: 0, sum: [0, 0, 0] as WaveRgb };
	for (let i = 0; i + 3 < pixels.length; i += 4) {
		if ((pixels[i + 3] ?? 0) < 128) continue;
		const r = (pixels[i] ?? 0) / 255;
		const g = (pixels[i + 1] ?? 0) / 255;
		const b = (pixels[i + 2] ?? 0) / 255;
		all.count++;
		all.sum = [all.sum[0] + r, all.sum[1] + g, all.sum[2] + b];
		const { hue, chroma } = rgbHueAndChroma(r, g, b);
		if (chroma < MIN_HUE_CHROMA) continue;
		const bin = bins[Math.floor(hue / (360 / HUE_BINS)) % HUE_BINS];
		if (!bin) continue;
		bin.weight += chroma;
		bin.count++;
		bin.sum = [bin.sum[0] + r, bin.sum[1] + g, bin.sum[2] + b];
	}
	if (all.count === 0) return null;
	const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
	const { count, sum } =
		best.count / all.count >= MIN_COLORED_SHARE ? best : all;
	return [sum[0] / count, sum[1] / count, sum[2] / count];
}

/** `#rgb` or `#rrggbb` to unit RGB; null when it is neither. */
export function waveColorFromHex(hex: string): WaveRgb | null {
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
	const digits = short
		? short.slice(1).map((digit) => digit + digit)
		: /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)?.slice(1);
	if (!digits) return null;
	const [r = 0, g = 0, b = 0] = digits.map(
		(pair) => Number.parseInt(pair, 16) / 255,
	);
	return [r, g, b];
}

function rgbFromHsl(
	hue: number,
	saturation: number,
	lightness: number,
): WaveRgb {
	const reach = saturation * Math.min(lightness, 1 - lightness);
	const channel = (n: number) => {
		const k = (n + hue / 30) % 12;
		return lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
	};
	return [channel(0), channel(8), channel(4)];
}

const lightnessOf = (color: WaveRgb) =>
	(Math.max(...color) + Math.min(...color)) / 2;

/** The same hue and saturation at another lightness. */
function withLightness(color: WaveRgb, lightness: number): WaveRgb {
	const { hue, chroma } = rgbHueAndChroma(...color);
	const room = 1 - Math.abs(2 * lightnessOf(color) - 1);
	const saturation = room > 0 ? Math.min(1, chroma / room) : 0;
	return rgbFromHsl(hue, saturation, lightness);
}

/** A steady colour for patrons with neither an accent nor a photo. */
export function fallbackWaveColor(handle: string): WaveRgb {
	let hash = 0;
	for (const char of handle.toLowerCase()) {
		hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
	}
	return rgbFromHsl(hash % 360, 0.6, 0.6);
}

/**
 * Fits both patrons' colours for the stage. Hue is never touched, because it
 * is what ties a wave to its patron: too dark or light moves into range, and
 * two that look alike become a light and a deep version.
 */
export function waveColorPair(a: WaveRgb, b: WaveRgb): [WaveRgb, WaveRgb] {
	const readable = (color: WaveRgb) =>
		withLightness(
			color,
			Math.min(MAX_LIGHTNESS, Math.max(MIN_LIGHTNESS, lightnessOf(color))),
		);
	const pair: [WaveRgb, WaveRgb] = [readable(a), readable(b)];
	const distance = Math.hypot(
		pair[0][0] - pair[1][0],
		pair[0][1] - pair[1][1],
		pair[0][2] - pair[1][2],
	);
	if (distance >= MIN_COLOR_DISTANCE) return pair;
	const firstIsLighter = lightnessOf(a) >= lightnessOf(b);
	return [
		withLightness(a, firstIsLighter ? MAX_LIGHTNESS : MIN_LIGHTNESS),
		withLightness(b, firstIsLighter ? MIN_LIGHTNESS : MAX_LIGHTNESS),
	];
}

/** Moves `from` towards `to`; `share` 1 arrives. */
export function mixWaveColor(
	from: WaveRgb,
	to: WaveRgb,
	share: number,
): WaveRgb {
	const mix = (x: number, y: number) => x + (y - x) * share;
	return [mix(from[0], to[0]), mix(from[1], to[1]), mix(from[2], to[2])];
}
