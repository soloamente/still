/** The song in Cider as last seen, and whether its play was counted. */
export type Heard = { key: string; elapsed: number; isCounted: boolean };

type Seen = {
	title: string;
	artistName: string;
	isPlaying: boolean;
	/** Seconds. */
	elapsed: number;
	duration: number;
};

/** Half a minute counts as a play, or half of a shorter song. */
const PLAY_SECONDS = 30;
/** Going back further than this, to the beginning, is a new play. */
const JITTER_SECONDS = 5;
const BEGINNING_SECONDS = 60;

/** Called every few seconds. `isPlay` is true once for each time a song is heard. */
export function hearSong(
	last: Heard | null,
	seen: Seen,
): { heard: Heard; isPlay: boolean } {
	const key = `${seen.title}|${seen.artistName}`.toLowerCase();
	const isRestarted =
		last !== null &&
		seen.elapsed < last.elapsed - JITTER_SECONDS &&
		seen.elapsed < BEGINNING_SECONDS;
	const wasCounted = last?.key === key && !isRestarted && last.isCounted;
	const needed = seen.duration
		? Math.min(PLAY_SECONDS, seen.duration / 2)
		: PLAY_SECONDS;
	const isPlay = !wasCounted && seen.isPlaying && seen.elapsed >= needed;
	return {
		heard: { key, elapsed: seen.elapsed, isCounted: wasCounted || isPlay },
		isPlay,
	};
}
