import {
	isPresenceStatus,
	type PresenceDotState,
	type PresenceStatus,
	resolvePresenceState,
} from "@still/realtime";
import { useSyncExternalStore } from "react";

import { savePresenceStatusClient } from "@/lib/fetch-patron-online";
import {
	createOwnPresenceStore,
	EMPTY_OWN_PRESENCE,
	type OwnPresence,
	type OwnStatusMessage,
} from "@/lib/own-presence-store";
import { toast } from "@/lib/toast";

const HINT_STORAGE_KEY = "still:presence-status:v1";
const CHANNEL_NAME = "still:presence-status";

function readHint(handle: string): PresenceStatus | null {
	try {
		const raw = window.localStorage.getItem(HINT_STORAGE_KEY);
		const hint = raw ? (JSON.parse(raw) as Partial<OwnStatusMessage>) : null;
		return hint?.handle === handle && isPresenceStatus(hint.status)
			? hint.status
			: null;
	} catch {
		return null;
	}
}

function writeHint(message: OwnStatusMessage) {
	try {
		window.localStorage.setItem(HINT_STORAGE_KEY, JSON.stringify(message));
	} catch {
		// Storage is off or full: the server's answer still arrives a moment later.
	}
}

const channel =
	typeof window !== "undefined" && "BroadcastChannel" in window
		? new BroadcastChannel(CHANNEL_NAME)
		: null;

export const ownPresenceStore = createOwnPresenceStore({
	save: savePresenceStatusClient,
	onSaveFailed: (retry) =>
		toast.failed("Couldn't change your status. Try again.", retry),
	announce: (message) => channel?.postMessage(message),
	readHint,
	writeHint,
	now: () => Date.now(),
});

if (channel) {
	channel.onmessage = (event: MessageEvent<Partial<OwnStatusMessage>>) => {
		const { handle, status } = event.data ?? {};
		if (typeof handle !== "string" || !isPresenceStatus(status)) return;
		ownPresenceStore.applyFromOtherTab({ handle, status });
	};
}

const getServerSnapshot = () => EMPTY_OWN_PRESENCE;

export function useOwnPresence(): OwnPresence & { state: PresenceDotState } {
	const own = useSyncExternalStore(
		ownPresenceStore.subscribe,
		ownPresenceStore.getSnapshot,
		getServerSnapshot,
	);
	return { ...own, state: resolvePresenceState(own.status, own.autoState) };
}
