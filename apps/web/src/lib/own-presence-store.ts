import type { PresenceStatus, RealtimeActivityState } from "@still/realtime";

import { normalizePatronOnlineHandle } from "@/lib/patron-online-presence";

export type OwnPresence = {
	/** Null until the signed-in shell has mounted, and for guests. */
	handle: string | null;
	status: PresenceStatus;
	/** What the dot shows while the status is `online`. */
	autoState: RealtimeActivityState;
};

export const EMPTY_OWN_PRESENCE: OwnPresence = {
	handle: null,
	status: "online",
	autoState: "active",
};

export type OwnStatusMessage = { handle: string; status: PresenceStatus };

export type OwnPresenceStoreDeps = {
	save: (status: PresenceStatus, rooms: string[]) => Promise<boolean>;
	/** Saving failed and the dot went back; `retry` picks the same status again. */
	onSaveFailed: (retry: () => void) => void;
	/** Tell this person's other tabs. */
	announce: (message: OwnStatusMessage) => void;
	readHint: (handle: string) => PresenceStatus | null;
	writeHint: (message: OwnStatusMessage) => void;
	now: () => number;
};

/**
 * The signed-in person's own presence. It lives outside React context because the
 * phone account sheet renders above the presence provider.
 */
export function createOwnPresenceStore(deps: OwnPresenceStoreDeps) {
	let state = EMPTY_OWN_PRESENCE;
	let savedStatus: PresenceStatus = "online";
	let lastChangeAt = Number.NEGATIVE_INFINITY;
	let latestChoice = 0;
	let pendingSaves = 0;
	let saveQueue: Promise<void> = Promise.resolve();
	const listeners = new Set<() => void>();
	const listingRooms = new Set<string>();

	function update(patch: Partial<OwnPresence>) {
		const next = { ...state, ...patch };
		if (
			next.handle === state.handle &&
			next.status === state.status &&
			next.autoState === state.autoState
		) {
			return;
		}
		state = next;
		for (const listener of listeners) listener();
	}

	function settle(status: PresenceStatus) {
		savedStatus = status;
		lastChangeAt = deps.now();
		if (state.handle) deps.writeHint({ handle: state.handle, status });
	}

	/** A reply asked for before the latest change describes the old status. */
	function isOutdated(requestedAt: number): boolean {
		return pendingSaves > 0 || requestedAt <= lastChangeAt;
	}

	async function save(status: PresenceStatus, choiceId: number) {
		const handle = state.handle;
		const saved = await deps.save(status, [...listingRooms]);
		pendingSaves -= 1;
		// Signed out or switched account while saving.
		if (!handle || state.handle !== handle) return;
		if (saved) {
			settle(status);
			deps.announce({ handle, status });
			return;
		}
		if (choiceId !== latestChoice) return;
		lastChangeAt = deps.now();
		update({ status: savedStatus });
		deps.onSaveFailed(() => choose(status));
	}

	function choose(status: PresenceStatus): Promise<void> {
		if (!state.handle || status === state.status) return Promise.resolve();
		latestChoice += 1;
		pendingSaves += 1;
		const choiceId = latestChoice;
		update({ status });
		// One at a time, so two quick picks can't reach the server out of order.
		saveQueue = saveQueue.then(() => save(status, choiceId));
		return saveQueue;
	}

	return {
		getSnapshot: () => state,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		choose,
		setViewer(rawHandle: string | null) {
			const handle = rawHandle ? normalizePatronOnlineHandle(rawHandle) : null;
			if (handle === state.handle) return;
			savedStatus = (handle && deps.readHint(handle)) || "online";
			lastChangeAt = Number.NEGATIVE_INFINITY;
			update({ ...EMPTY_OWN_PRESENCE, handle, status: savedStatus });
		},
		setAutoState(autoState: RealtimeActivityState) {
			update({ autoState });
		},
		applyServerStatus(status: PresenceStatus, requestedAt: number) {
			if (!state.handle || isOutdated(requestedAt)) return;
			savedStatus = status;
			deps.writeHint({ handle: state.handle, status });
			update({ status });
		},
		/** Another tab of the same person saved a status. */
		applyFromOtherTab(message: OwnStatusMessage) {
			if (message.handle !== state.handle || pendingSaves > 0) return;
			settle(message.status);
			update({ status: message.status });
		},
		/** Title pages open in this tab, refreshed for the others there on a change. */
		registerListingRoom(roomId: string) {
			listingRooms.add(roomId);
			return () => {
				listingRooms.delete(roomId);
			};
		},
	};
}
