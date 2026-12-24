"use client";

import {
	listingGameRoomId,
	listingMovieRoomId,
	listingTvRoomId,
} from "@still/realtime";
import { useCallback, useEffect, useRef, useState } from "react";

import { useRegisterRealtimeRoom } from "@/components/realtime/realtime-root-provider";
import {
	usePatronActivityFlipHeartbeat,
	useReadAggregatePatronActivityState,
} from "@/hooks/use-patron-activity-tracker";
import {
	useRealtimeConnection,
	useRealtimeHeartbeat,
} from "@/hooks/use-realtime-connection";
import { useRealtimeSubscription } from "@/hooks/use-realtime-subscription";
import { isDocumentHidden, startVisiblePoll } from "@/lib/document-visibility";
import {
	fetchListingPresenceSnapshot,
	type ListingPresenceSnapshot,
	leaveListingPresenceClient,
	touchListingPresenceClient,
} from "@/lib/fetch-listing-presence";
import { shouldRefetchListingSnapshotAfterHeartbeat } from "@/lib/listing-presence-refetch";
import { ownPresenceStore } from "@/lib/own-presence";
import { createPresenceHeartbeatScheduler } from "@/lib/presence-heartbeat-scheduler";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";

const HEARTBEAT_MS = 25_000;
const POLL_MS = 30_000;
/**
 * Hard floor between presence-event-driven snapshot refetches. A popular title's
 * room emits `presence.updated` repeatedly as viewers flip active/away; a debounce
 * never settles under a continuous stream, so use a min-interval throttle to cap
 * the server→Worker→Neon refetch rate.
 */
const REFETCH_THROTTLE_MS = 8_000;

export type ListingPresenceSurface = "movie" | "tv" | "game";

const EMPTY_SNAPSHOT: ListingPresenceSnapshot = {
	viewerCount: 0,
	viewingPatrons: [],
};

function realtimeClientEnabled(): boolean {
	return process.env.NEXT_PUBLIC_REALTIME_ENABLED !== "false";
}

/** Build the listing SSE room id from kind + TMDb id when `roomId` is omitted. */
export function resolveListingPresenceRoomId(
	listingKind: ListingPresenceSurface,
	listingId: number | string,
): string {
	switch (listingKind) {
		case "movie":
			return listingMovieRoomId(listingId);
		case "tv":
			return listingTvRoomId(listingId);
		case "game":
			return listingGameRoomId(listingId);
		default: {
			const unhandled: never = listingKind;
			return unhandled;
		}
	}
}

/**
 * Heartbeat + leave lifecycle for movie/TV detail presence.
 * Registers the listing room on the app-shell SSE socket and refetches on
 * `presence.updated`; polls when disconnected.
 */
export function useListingPresence({
	roomId: roomIdProp,
	listingKind,
	listingId,
	enabled = true,
}: {
	roomId?: string;
	listingKind: ListingPresenceSurface;
	listingId: number | string;
	enabled?: boolean;
}): ListingPresenceSnapshot {
	const roomId =
		roomIdProp ?? resolveListingPresenceRoomId(listingKind, listingId);
	const connected = useRealtimeConnection();
	const { transport, sendHeartbeat } = useRealtimeHeartbeat();
	const active = enabled && Boolean(roomId) && realtimeClientEnabled();
	const readAggregatePatronActivityState =
		useReadAggregatePatronActivityState();
	const heartbeatSchedulerRef = useRef<ReturnType<
		typeof createPresenceHeartbeatScheduler
	> | null>(null);

	const [snapshot, setSnapshot] =
		useState<ListingPresenceSnapshot>(EMPTY_SNAPSHOT);

	const joinedRef = useRef(false);
	const leftRef = useRef(false);
	const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const lastRefetchRef = useRef(0);
	// Read inside the heartbeat closure without restarting the heartbeat loop.
	const connectedRef = useRef(connected);
	useEffect(() => {
		connectedRef.current = connected;
	}, [connected]);
	const lastSnapshotAtRef = useRef(0);

	// Changing your status refreshes this page for everyone else on it.
	useEffect(() => {
		if (!active) return;
		return ownPresenceStore.registerListingRoom(roomId);
	}, [active, roomId]);

	const refetchSnapshot = useCallback(
		async (signal?: AbortSignal) => {
			const next = await fetchListingPresenceSnapshot(roomId, signal);
			if (!next) return;
			lastSnapshotAtRef.current = Date.now();
			setSnapshot(next);
		},
		[roomId],
	);

	// Throttle (not debounce): one refetch per REFETCH_THROTTLE_MS regardless of how
	// many presence.updated events arrive, guaranteeing a hard ceiling on refetch rate.
	const scheduleRefetch = useCallback(() => {
		// Hidden tabs ignore the event stream; the visible poll catches up on return.
		if (isDocumentHidden()) return;
		if (refetchTimerRef.current) return;
		const elapsed = Date.now() - lastRefetchRef.current;
		const delay = Math.max(0, REFETCH_THROTTLE_MS - elapsed);
		refetchTimerRef.current = setTimeout(() => {
			refetchTimerRef.current = null;
			lastRefetchRef.current = Date.now();
			void refetchSnapshot();
		}, delay);
	}, [refetchSnapshot]);

	const leavePresence = useCallback(
		(opts?: { keepalive?: boolean; trackLeave?: boolean }) => {
			if (leftRef.current) return;
			leftRef.current = true;

			if (opts?.trackLeave !== false && joinedRef.current) {
				joinedRef.current = false;
				trackSenseProductEvent("realtime.presence.leave", {
					surface: listingKind,
					listingId: String(listingId),
				});
			}

			void leaveListingPresenceClient(roomId, {
				keepalive: opts?.keepalive,
			});
		},
		[listingId, listingKind, roomId],
	);

	usePatronActivityFlipHeartbeat((state) => {
		if (!active || leftRef.current) return;
		heartbeatSchedulerRef.current?.onActivityChange(state);
	}, active);

	useRegisterRealtimeRoom(active ? roomId : null);

	useRealtimeSubscription({
		room: roomId,
		enabled: active,
		onEvent: (event) => {
			if (event.type !== "presence.updated") return;
			scheduleRefetch();
		},
	});

	// Initial snapshot, heartbeat loop, and cleanup leave.
	useEffect(() => {
		if (!active) {
			setSnapshot(EMPTY_SNAPSHOT);
			joinedRef.current = false;
			leftRef.current = false;
			return;
		}

		leftRef.current = false;
		// New room: the first heartbeat must load its snapshot.
		lastSnapshotAtRef.current = 0;
		let unmounted = false;
		const abort = new AbortController();

		const scheduler = createPresenceHeartbeatScheduler(
			readAggregatePatronActivityState,
			async (state, opts) => {
				// WS updates the Worker DO; HTTP POST updates Upstash Redis — always
				// mirror patron-online-provider and post both when WS is connected.
				if (transport === "ws" && !opts?.keepalive) {
					sendHeartbeat(roomId, state);
				}
				const ok = await touchListingPresenceClient(roomId, state, opts);
				if (!ok || unmounted) return false;

				if (!joinedRef.current) {
					joinedRef.current = true;
					trackSenseProductEvent("realtime.presence.join", {
						surface: listingKind,
						listingId: String(listingId),
					});
				}

				// First beat always loads the snapshot; after that, connected tabs
				// rely on presence.updated and hidden tabs skip it entirely.
				if (
					shouldRefetchListingSnapshotAfterHeartbeat({
						hidden: isDocumentHidden(),
						connected: connectedRef.current,
						msSinceLastSnapshot: Date.now() - lastSnapshotAtRef.current,
					})
				) {
					await refetchSnapshot(abort.signal);
				}
				return true;
			},
		);
		heartbeatSchedulerRef.current = scheduler;
		void scheduler.tick();

		const heartbeatTimer = setInterval(() => {
			if (!unmounted) void scheduler.tick();
		}, HEARTBEAT_MS);

		return () => {
			unmounted = true;
			abort.abort();
			clearInterval(heartbeatTimer);
			scheduler.dispose();
			heartbeatSchedulerRef.current = null;
			if (refetchTimerRef.current) {
				clearTimeout(refetchTimerRef.current);
				refetchTimerRef.current = null;
			}
			leavePresence();
		};
	}, [
		active,
		leavePresence,
		listingId,
		listingKind,
		readAggregatePatronActivityState,
		refetchSnapshot,
		roomId,
		sendHeartbeat,
		transport,
	]);

	// Keepalive leave when the tab closes before React cleanup runs.
	useEffect(() => {
		if (!active) return;

		const onPageHide = () => {
			leavePresence({ keepalive: true, trackLeave: false });
		};

		window.addEventListener("pagehide", onPageHide);
		return () => window.removeEventListener("pagehide", onPageHide);
	}, [active, leavePresence]);

	// Poll fallback while SSE is disconnected.
	useEffect(() => {
		if (!active || connected) return;

		return startVisiblePoll(() => {
			void refetchSnapshot();
		}, POLL_MS);
	}, [active, connected, refetchSnapshot]);

	return snapshot;
}
