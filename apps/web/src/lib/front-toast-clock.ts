/** After a pause, a toast always stays at least this long. */
const MIN_AFTER_PAUSE_MS = 1000;

export interface ClockedToast {
	id: string;
	/** Changes with every update, which starts the time over. */
	version: number;
	duration: number;
}

export interface FrontToastClock {
	/** `toasts` newest first. Only the first one counts down, and only while `running`. */
	sync: (toasts: readonly ClockedToast[], running: boolean) => void;
	destroy: () => void;
}

interface Countdown {
	version: number;
	remaining: number;
}

interface ActiveCountdown {
	id: string;
	startedAt: number;
	timer: ReturnType<typeof setTimeout>;
}

/**
 * Counts down only the toast people can read. One covered by a newer toast
 * keeps the time it has left, so nothing expires unseen behind the front.
 */
export function createFrontToastClock(
	expire: (id: string) => void,
): FrontToastClock {
	let countdowns: ReadonlyMap<string, Countdown> = new Map();
	let active: ActiveCountdown | undefined;

	function stop(): void {
		if (!active) return;
		const { id, startedAt, timer } = active;
		clearTimeout(timer);
		active = undefined;
		const countdown = countdowns.get(id);
		if (!countdown) return;
		const left = countdown.remaining - (Date.now() - startedAt);
		countdowns = new Map(countdowns).set(id, {
			...countdown,
			remaining: Math.max(MIN_AFTER_PAUSE_MS, left),
		});
	}

	function countdownFor(item: ClockedToast): Countdown {
		const known = countdowns.get(item.id);
		return known?.version === item.version
			? known
			: { version: item.version, remaining: item.duration };
	}

	function sync(toasts: readonly ClockedToast[], running: boolean): void {
		const front = toasts[0];
		const isUnchanged =
			active !== undefined &&
			running &&
			front?.id === active.id &&
			countdowns.get(front.id)?.version === front.version;
		if (!isUnchanged) stop();
		countdowns = new Map(toasts.map((item) => [item.id, countdownFor(item)]));

		if (isUnchanged || !running || !front) return;
		const { remaining } = countdownFor(front);
		if (!Number.isFinite(remaining)) return;
		active = {
			id: front.id,
			startedAt: Date.now(),
			timer: setTimeout(() => {
				active = undefined;
				expire(front.id);
			}, remaining),
		};
	}

	return { sync, destroy: stop };
}
