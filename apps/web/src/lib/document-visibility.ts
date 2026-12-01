/** True when the tab is in the background. Server render counts as visible. */
export function isDocumentHidden(): boolean {
	return typeof document !== "undefined" && document.hidden;
}

/**
 * Interval poll that skips ticks while the tab is hidden and runs once as soon
 * as the tab becomes visible again. Background tabs left open all day were the
 * bulk of Vercel invocations, Upstash commands, and Neon wake-ups.
 * Returns a stop function for effect cleanup.
 */
export function startVisiblePoll(
	poll: () => void,
	intervalMs: number,
): () => void {
	const timer = setInterval(() => {
		if (!isDocumentHidden()) poll();
	}, intervalMs);

	const handleVisibilityChange = () => {
		if (!isDocumentHidden()) poll();
	};
	document.addEventListener("visibilitychange", handleVisibilityChange);

	return () => {
		clearInterval(timer);
		document.removeEventListener("visibilitychange", handleVisibilityChange);
	};
}

/**
 * Calls `onHiddenLong` once the tab has stayed hidden for `graceMs`, and
 * `onVisible` when it comes back after that. Quick tab switches inside the
 * grace fire nothing, so long-lived connections are not torn down needlessly.
 * Returns a stop function for effect cleanup.
 */
export function watchHiddenFor(
	graceMs: number,
	handlers: { onHiddenLong: () => void; onVisible: () => void },
): () => void {
	let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
	let firedHidden = false;

	const clearHiddenTimer = () => {
		if (!hiddenTimer) return;
		clearTimeout(hiddenTimer);
		hiddenTimer = null;
	};

	const handleVisibilityChange = () => {
		if (isDocumentHidden()) {
			if (hiddenTimer || firedHidden) return;
			hiddenTimer = setTimeout(() => {
				hiddenTimer = null;
				firedHidden = true;
				handlers.onHiddenLong();
			}, graceMs);
			return;
		}

		clearHiddenTimer();
		if (!firedHidden) return;
		firedHidden = false;
		handlers.onVisible();
	};
	document.addEventListener("visibilitychange", handleVisibilityChange);
	// Mounted in an already-hidden tab (e.g. opened in background).
	if (isDocumentHidden()) handleVisibilityChange();

	return () => {
		clearHiddenTimer();
		document.removeEventListener("visibilitychange", handleVisibilityChange);
	};
}
