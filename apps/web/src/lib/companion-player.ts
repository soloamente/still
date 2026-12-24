/**
 * The moments of the extension page's example player. The numbers are the
 * extension's own (`apps/sense-companion`): it logs at 90% and counts down
 * over the last 15 minutes before that.
 */
export const COMPANION_LOG_RATIO = 0.9;
export const COMPANION_COUNTDOWN_SEC = 15 * 60;

/** Share of the runtime shown as plain "Watching" before the countdown. */
const LEAD_IN_RATIO = 0.05;

export type CompanionStage = "watching" | "countdown" | "logged";

/** The second the extension writes the diary entry. */
export function companionLogSec(durationSec: number): number {
	return Math.round(durationSec * COMPANION_LOG_RATIO);
}

/** Where the example starts playing: just before the countdown appears. */
export function companionStartSec(durationSec: number): number {
	const countdownSec = companionLogSec(durationSec) - COMPANION_COUNTDOWN_SEC;
	return Math.max(0, Math.round(countdownSec - durationSec * LEAD_IN_RATIO));
}

export function companionStageAt(
	positionSec: number,
	durationSec: number,
): CompanionStage {
	const remainingSec = companionLogSec(durationSec) - positionSec;
	if (remainingSec <= 0) return "logged";
	return remainingSec <= COMPANION_COUNTDOWN_SEC ? "countdown" : "watching";
}

/** Same rounding as the extension's pill: never "0 min". */
export function companionMinutesLeft(
	positionSec: number,
	durationSec: number,
): string {
	const remainingSec = companionLogSec(durationSec) - positionSec;
	return `${Math.max(1, Math.ceil(remainingSec / 60))} min`;
}

/** 0 when the countdown appears, 1 when the title is logged. */
export function companionCountdownProgress(
	positionSec: number,
	durationSec: number,
): number {
	const remainingSec = companionLogSec(durationSec) - positionSec;
	return Math.min(1, Math.max(0, 1 - remainingSec / COMPANION_COUNTDOWN_SEC));
}
