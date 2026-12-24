/**
 * Where the light falls on a foil poster, as background positions in percent.
 * Pointer and phone tilt both end up here; scroll is added in CSS.
 */

export type FoilPosition = { x: number; y: number };

/** How far the light travels for each degree the phone is tilted. */
const PERCENT_PER_DEGREE = 1.8;
/** The resting angle follows the hand this fast, so any grip becomes "flat". */
const REST_ANGLE_EASE = 0.02;

function clampPercent(value: number): number {
	return Math.min(100, Math.max(0, value));
}

export function foilPositionFromPointer(
	pointer: { x: number; y: number },
	rect: { left: number; top: number; width: number; height: number },
): FoilPosition | null {
	if (rect.width <= 0 || rect.height <= 0) return null;
	return {
		x: clampPercent(((pointer.x - rect.left) / rect.width) * 100),
		y: clampPercent(((pointer.y - rect.top) / rect.height) * 100),
	};
}

export type DeviceTilt = { beta: number; gamma: number };

/** Moves the resting angle a little towards how the phone is held now. */
export function easeRestTilt(
	rest: DeviceTilt | null,
	tilt: DeviceTilt,
): DeviceTilt {
	if (!rest) return tilt;
	return {
		beta: rest.beta + (tilt.beta - rest.beta) * REST_ANGLE_EASE,
		gamma: rest.gamma + (tilt.gamma - rest.gamma) * REST_ANGLE_EASE,
	};
}

export function foilPositionFromTilt(
	tilt: DeviceTilt,
	rest: DeviceTilt,
): FoilPosition {
	return {
		x: clampPercent(50 + (tilt.gamma - rest.gamma) * PERCENT_PER_DEGREE),
		y: clampPercent(50 + (tilt.beta - rest.beta) * PERCENT_PER_DEGREE),
	};
}
