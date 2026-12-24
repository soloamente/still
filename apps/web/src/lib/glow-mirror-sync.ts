/** YouTube's own state numbers, from its IFrame API. */
const PLAYING = 1;
const PAUSED = 2;

/** The glow is a heavy blur, so half a second apart still looks in step. */
const MAX_DRIFT_SECONDS = 0.5;
/** A seek takes time to land; asking again sooner would never let it settle. */
const SEEK_COOLDOWN_MS = 2500;

export type PlayerReading = { state: number; time: number };

export type MirrorAction =
	| { kind: "none" }
	| { kind: "play" }
	| { kind: "pause" }
	| { kind: "seek"; to: number };

/** What the glow's copy of the trailer must do to match the one being watched. */
export function mirrorAction(
	main: PlayerReading,
	mirror: PlayerReading,
	msSinceSeek: number,
): MirrorAction {
	if (main.state === PAUSED) {
		return mirror.state === PLAYING ? { kind: "pause" } : { kind: "none" };
	}
	if (main.state !== PLAYING) return { kind: "none" };
	const drift = Math.abs(main.time - mirror.time);
	if (drift > MAX_DRIFT_SECONDS && msSinceSeek >= SEEK_COOLDOWN_MS) {
		return { kind: "seek", to: main.time };
	}
	return mirror.state === PAUSED ? { kind: "play" } : { kind: "none" };
}
