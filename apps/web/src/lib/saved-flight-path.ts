import type { SavedFlightPoint } from "./saved-flight";

/**
 * Path of the poster that flies into the header **Saved** button.
 *
 * The rise and the trip overlap and are added together, so the poster never stops between
 * them. The result is sampled into plain linear `transform` / `opacity` keyframes, which the
 * browser can play off the main thread while the save refetches and mounts its toast.
 */

/** Poster box at full size (2:3). It is only ever scaled down, so it stays sharp. */
export const FLIGHT_POSTER_WIDTH = 104;
export const FLIGHT_POSTER_HEIGHT = 156;

const RISE_MS = 380;
/** The trip starts while the poster is still rising, almost at once. */
const TRIP_START_MS = 90;
const RISE_PX = 72;
const START_SCALE = 0.4;
const END_SCALE = 0.2;
const MAX_TILT_DEG = 7;
const FADE_IN_MS = 70;
/** Share of the trip after which the poster dissolves into the button. */
const FADE_OUT_FROM = 0.8;
/** Share of the trip at which the poster reads as arrived, so the pill opens. */
const ARRIVED_AT = 0.8;
const TRIP_MIN_MS = 760;
const TRIP_MAX_MS = 1090;
const SAMPLES = 60;

export type SavedFlightPath = {
	keyframes: Keyframe[];
	durationMs: number;
	/** When the header button should start turning into **Saved**. */
	arriveMs: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Zero speed at both ends, but quick to get going. */
const tripEase = (t: number) => {
	const early = t ** 0.9;
	return early * early * (3 - 2 * early);
};

/** Longer trips take longer, so the poster stays followable on wide screens. */
function tripDuration(origin: SavedFlightPoint, target: SavedFlightPoint) {
	const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
	return Math.min(TRIP_MAX_MS, Math.max(TRIP_MIN_MS, 600 + distance * 0.35));
}

export function buildSavedFlightPath(
	origin: SavedFlightPoint,
	target: SavedFlightPoint,
): SavedFlightPath {
	const tripMs = tripDuration(origin, target);
	const durationMs = TRIP_START_MS + tripMs;
	const rise = Math.min(RISE_PX, Math.max(0, origin.y - target.y) * 0.5);
	const tilt =
		Math.max(-1, Math.min(1, (target.x - origin.x) / 400)) * MAX_TILT_DEG;

	const keyframes = Array.from({ length: SAMPLES + 1 }, (_, i): Keyframe => {
		const ms = (i / SAMPLES) * durationMs;
		const lift = easeOut(clamp01(ms / RISE_MS));
		const trip = clamp01((ms - TRIP_START_MS) / tripMs);
		const along = tripEase(trip);
		// Sideways lags behind upwards, which bends the trip into an arc.
		const sideways = along ** 1.35;
		const fromY = origin.y - rise * lift;
		const x = origin.x + (target.x - origin.x) * sideways;
		const y = fromY + (target.y - fromY) * along;
		const scale =
			(START_SCALE + (1 - START_SCALE) * lift) *
			(1 - (1 - END_SCALE) * along ** 2.2);
		const rotate = tilt * Math.sin(Math.PI * along);
		const fadeOut = clamp01((trip - FADE_OUT_FROM) / (1 - FADE_OUT_FROM));
		const left = x - FLIGHT_POSTER_WIDTH / 2;
		const top = y - FLIGHT_POSTER_HEIGHT / 2;
		return {
			offset: i / SAMPLES,
			opacity: Number((clamp01(ms / FADE_IN_MS) * (1 - fadeOut)).toFixed(3)),
			transform: `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0) rotate(${rotate.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
		};
	});

	return {
		keyframes,
		durationMs,
		arriveMs: TRIP_START_MS + tripMs * ARRIVED_AT,
	};
}
