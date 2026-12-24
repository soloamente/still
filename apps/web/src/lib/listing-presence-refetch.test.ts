import { describe, expect, test } from "bun:test";

import {
	LISTING_PRESENCE_CONNECTED_REFRESH_MS,
	shouldRefetchListingSnapshotAfterHeartbeat,
} from "./listing-presence-refetch";

describe("shouldRefetchListingSnapshotAfterHeartbeat", () => {
	test("hidden tabs never refetch", () => {
		expect(
			shouldRefetchListingSnapshotAfterHeartbeat({
				hidden: true,
				connected: false,
				msSinceLastSnapshot: Number.POSITIVE_INFINITY,
			}),
		).toBe(false);
	});

	test("disconnected tabs refetch every beat", () => {
		expect(
			shouldRefetchListingSnapshotAfterHeartbeat({
				hidden: false,
				connected: false,
				msSinceLastSnapshot: 0,
			}),
		).toBe(true);
	});

	test("connected tabs rely on events until the safety interval", () => {
		expect(
			shouldRefetchListingSnapshotAfterHeartbeat({
				hidden: false,
				connected: true,
				msSinceLastSnapshot: LISTING_PRESENCE_CONNECTED_REFRESH_MS - 1,
			}),
		).toBe(false);
		expect(
			shouldRefetchListingSnapshotAfterHeartbeat({
				hidden: false,
				connected: true,
				msSinceLastSnapshot: LISTING_PRESENCE_CONNECTED_REFRESH_MS,
			}),
		).toBe(true);
	});
});
