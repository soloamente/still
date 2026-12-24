type SaveQueueOptions<Values extends object> = {
	/** Rejects when the server refused the change. */
	send: (changes: Partial<Values>) => Promise<void>;
	onSaved: (changes: Partial<Values>) => void;
	/** Only the changes nobody replaced while the request was running. */
	onFailed: (changes: Partial<Values>, error: unknown) => void;
	/** Everything queued has been answered. */
	onIdle?: () => void;
};

export type SettingsSaveQueue<Values extends object> = {
	/** `settleMs` waits for a control that fires while dragging, such as a color area. */
	add: (changes: Partial<Values>, settleMs?: number) => void;
	/** Sends anything still settling. For leaving the page. */
	flush: () => void;
	isPending: (key: keyof Values) => boolean;
};

/**
 * Saves settings one request at a time. Changes made during a request are merged
 * into the next one, so replies can't land out of order and a burst of toggles
 * stays well under the profile endpoint's rate limit.
 */
export function createSettingsSaveQueue<Values extends object>({
	send,
	onSaved,
	onFailed,
	onIdle,
}: SaveQueueOptions<Values>): SettingsSaveQueue<Values> {
	let waiting: Partial<Values> = {};
	let sending: Partial<Values> | null = null;
	let settleTimer: ReturnType<typeof setTimeout> | null = null;

	const hasWaiting = () => Object.keys(waiting).length > 0;

	const run = async () => {
		if (sending || settleTimer || !hasWaiting()) return;
		const changes = waiting;
		waiting = {};
		sending = changes;
		try {
			await send(changes);
			sending = null;
			onSaved(changes);
		} catch (error) {
			sending = null;
			const stale = Object.fromEntries(
				Object.entries(changes).filter(([key]) => !(key in waiting)),
			) as Partial<Values>;
			if (Object.keys(stale).length > 0) onFailed(stale, error);
		}
		if (hasWaiting()) void run();
		else onIdle?.();
	};

	const clearSettle = () => {
		if (settleTimer) clearTimeout(settleTimer);
		settleTimer = null;
	};

	return {
		add(changes, settleMs = 0) {
			waiting = { ...waiting, ...changes };
			clearSettle();
			if (settleMs > 0) {
				settleTimer = setTimeout(() => {
					settleTimer = null;
					void run();
				}, settleMs);
				return;
			}
			void run();
		},
		flush() {
			clearSettle();
			void run();
		},
		isPending: (key) => key in waiting || (sending !== null && key in sending),
	};
}
