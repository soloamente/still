/** How the 3D card turns. Angles in radians, time in seconds; no three.js here. */
export interface CardMotion {
	yaw: number;
	pitch: number;
	yawVelocity: number;
	pitchVelocity: number;
	/** Yaw it comes to rest at. */
	restYaw: number;
	/** Small lean toward the pointer, added to the rest pose. */
	leanYaw: number;
	leanPitch: number;
}

const STIFFNESS = 46;
const DAMPING = 9.5;
/** A fling coasts for about this long before it picks a face. */
const COAST_SECONDS = 0.42;
const MAX_VELOCITY = 16;
const MAX_PITCH = 1.1;
const MAX_STEP = 1 / 60;

export const RESTING_CARD: CardMotion = {
	yaw: 0,
	pitch: 0,
	yawVelocity: 0,
	pitchVelocity: 0,
	restYaw: 0,
	leanYaw: 0,
	leanPitch: 0,
};

const clamp = (value: number, limit: number) =>
	Math.min(limit, Math.max(-limit, value));

export function isBackUp(motion: CardMotion): boolean {
	return Math.cos(motion.restYaw) < 0;
}

/** Follows the finger 1:1. */
export function dragCard(
	motion: CardMotion,
	deltaYaw: number,
	deltaPitch: number,
): CardMotion {
	return {
		...motion,
		yaw: motion.yaw + deltaYaw,
		pitch: clamp(motion.pitch + deltaPitch, MAX_PITCH),
	};
}

/** Lets go at a speed: the card lands on the face the throw would reach. */
export function releaseCard(
	motion: CardMotion,
	yawVelocity: number,
	pitchVelocity: number,
): CardMotion {
	const velocity = clamp(yawVelocity, MAX_VELOCITY);
	const landing = motion.yaw + velocity * COAST_SECONDS;
	return {
		...motion,
		yawVelocity: velocity,
		pitchVelocity: clamp(pitchVelocity, MAX_VELOCITY),
		restYaw: Math.round(landing / Math.PI) * Math.PI,
	};
}

/** Turns to the other face, or by any whole number of half turns. */
export function turnCard(motion: CardMotion, halfTurns = 1): CardMotion {
	return { ...motion, restYaw: motion.restYaw + halfTurns * Math.PI };
}

function spring(
	position: number,
	velocity: number,
	target: number,
	dt: number,
): [number, number] {
	const next =
		velocity + (STIFFNESS * (target - position) - DAMPING * velocity) * dt;
	return [position + next * dt, next];
}

/** One frame. Long frames are split so a slow device never overshoots. */
export function stepCard(motion: CardMotion, seconds: number): CardMotion {
	let { yaw, pitch, yawVelocity, pitchVelocity } = motion;
	let left = Math.min(seconds, 0.1);
	while (left > 1e-6) {
		const dt = Math.min(left, MAX_STEP);
		[yaw, yawVelocity] = spring(
			yaw,
			yawVelocity,
			motion.restYaw + motion.leanYaw,
			dt,
		);
		[pitch, pitchVelocity] = spring(pitch, pitchVelocity, motion.leanPitch, dt);
		left -= dt;
	}
	return { ...motion, yaw, pitch, yawVelocity, pitchVelocity };
}

/** Straight to the rest pose, for reduced motion. */
export function settleCard(motion: CardMotion): CardMotion {
	return {
		...motion,
		yaw: motion.restYaw,
		pitch: 0,
		yawVelocity: 0,
		pitchVelocity: 0,
	};
}

export function isCardSettled(motion: CardMotion): boolean {
	return (
		Math.abs(motion.yaw - motion.restYaw - motion.leanYaw) < 0.0008 &&
		Math.abs(motion.pitch - motion.leanPitch) < 0.0008 &&
		Math.abs(motion.yawVelocity) < 0.004 &&
		Math.abs(motion.pitchVelocity) < 0.004
	);
}
