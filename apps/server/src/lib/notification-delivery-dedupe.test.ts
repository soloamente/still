import { beforeEach, describe, expect, mock, test } from "bun:test";

let insertedRows: { id: string }[] = [{ id: "ntf_1" }];
const insertValues = mock((_row: Record<string, unknown>) => ({
	onConflictDoNothing: () => ({ returning: async () => insertedRows }),
}));
const publishRealtimeEvent = mock(async () => {});

mock.module("@still/db", () => ({
	db: { insert: () => ({ values: insertValues }) },
	notification: { id: "id" },
	profile: {},
	follow: {},
}));
mock.module("./realtime-publish", () => ({ publishRealtimeEvent }));

const { deliverNotification, readNotificationPrefs } = await import(
	"./notification-delivery"
);
const prefs = readNotificationPrefs(null);

describe("deliverNotification with a dedupe key", () => {
	beforeEach(() => {
		insertValues.mockClear();
		publishRealtimeEvent.mockClear();
	});

	test("stores the key and reports an insert", async () => {
		insertedRows = [{ id: "ntf_1" }];
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			dedupeKey: "episode-night:2026-12-15",
			prefs,
		});
		expect(inserted).toBe(true);
		expect(insertValues.mock.calls[0]?.[0]?.dedupeKey).toBe(
			"episode-night:2026-12-15",
		);
		expect(publishRealtimeEvent).toHaveBeenCalledTimes(1);
	});

	test("a second run with the same key inserts nothing and publishes nothing", async () => {
		insertedRows = [];
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			dedupeKey: "episode-night:2026-12-15",
			prefs,
		});
		expect(inserted).toBe(false);
		expect(publishRealtimeEvent).not.toHaveBeenCalled();
	});

	test("a kind switched off inserts nothing", async () => {
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			prefs: { ...prefs, "tv.new_episode": false },
		});
		expect(inserted).toBe(false);
		expect(insertValues).not.toHaveBeenCalled();
	});
});
