/** Geometry and timing for a video tile that grows into the theater screen. */

export type MorphRect = {
	left: number;
	top: number;
	width: number;
	height: number;
};

export type TheaterMorphPose = {
	translate: string;
	scale: string;
	clipPath: string;
};

const MIN_OPEN_MS = 240;
const MAX_OPEN_MS = 520;

/** Critically damped spring as a CSS curve: quick away, no overshoot. */
export const THEATER_ENTER_EASING = (() => {
	const omega = 9.2;
	const steps = 24;
	const end = 1 - (1 + omega) * Math.exp(-omega);
	const points = Array.from({ length: steps + 1 }, (_, step) => {
		const t = step / steps;
		const x = 1 - (1 + omega * t) * Math.exp(-omega * t);
		return (x / end).toFixed(4);
	});
	return `linear(${points.join(", ")})`;
})();
export const THEATER_EXIT_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

/** Longer trips take longer, within limits. */
export function theaterMorphDuration(from: MorphRect, to: MorphRect): number {
	const travel = Math.hypot(
		from.left + from.width / 2 - (to.left + to.width / 2),
		from.top + from.height / 2 - (to.top + to.height / 2),
	);
	const growth =
		(Math.abs(from.width - to.width) + Math.abs(from.height - to.height)) / 2;
	return Math.round(
		Math.min(
			MAX_OPEN_MS,
			Math.max(MIN_OPEN_MS, 160 + 7 * Math.sqrt(travel + growth)),
		),
	);
}

/**
 * Where the screen has to sit so that it exactly covers the tile. One uniform
 * scale, so the picture never stretches; the clip crops any difference in shape
 * and keeps the corner radius constant on screen.
 */
export function theaterMorphPose(
	tile: MorphRect,
	screen: MorphRect,
	radiusPx: number,
): TheaterMorphPose {
	const scale = Math.max(
		tile.width / screen.width,
		tile.height / screen.height,
	);
	const x = tile.left + tile.width / 2 - (screen.left + screen.width / 2);
	const y = tile.top + tile.height / 2 - (screen.top + screen.height / 2);
	const insetX = Math.max(0, (screen.width - tile.width / scale) / 2);
	const insetY = Math.max(0, (screen.height - tile.height / scale) / 2);
	const px = (value: number) => `${Number(value.toFixed(2))}px`;
	return {
		translate: `${px(x)} ${px(y)}`,
		scale: String(Number(scale.toFixed(5))),
		clipPath: `inset(${px(insetY)} ${px(insetX)} round ${px(radiusPx / scale)})`,
	};
}

/** A tile that scrolled away or left the page is no place to fly back to. */
export function isRectOnScreen(
	rect: MorphRect,
	viewport: { width: number; height: number },
): boolean {
	return (
		rect.width > 0 &&
		rect.height > 0 &&
		rect.left < viewport.width &&
		rect.left + rect.width > 0 &&
		rect.top < viewport.height &&
		rect.top + rect.height > 0
	);
}
