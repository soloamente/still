/**
 * Safety refetch while the realtime stream is up. The server publishes
 * `presence.updated` on join / leave / away flips, but not when a crashed tab's
 * heartbeat simply goes stale, so connected tabs still refresh this often.
 */
export const LISTING_PRESENCE_CONNECTED_REFRESH_MS = 120_000;

/**
 * Whether a listing heartbeat should also refetch the viewer snapshot.
 * Disconnected tabs refetch every beat (no events arrive); connected tabs rely
 * on `presence.updated` and only refresh on the safety interval.
 */
export function shouldRefetchListingSnapshotAfterHeartbeat({
	hidden,
	connected,
	msSinceLastSnapshot,
}: {
	hidden: boolean;
	connected: boolean;
	msSinceLastSnapshot: number;
}): boolean {
	if (hidden) return false;
	if (!connected) return true;
	return msSinceLastSnapshot >= LISTING_PRESENCE_CONNECTED_REFRESH_MS;
}
