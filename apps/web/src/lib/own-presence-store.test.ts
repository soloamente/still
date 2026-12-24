import { describe, expect, test } from "bun:test";
import type { PresenceStatus } from "@still/realtime";

import { createOwnPresenceStore } from "./own-presence-store";

function setup(hint: PresenceStatus | null = null) {
	const saves: Array<{
		status: PresenceStatus;
		rooms: string[];
		finish: (saved: boolean) => void;
	}> = [];
	const announced: PresenceStatus[] = [];
	const retries: Array<() => void> = [];
	const clock = { now: 1_000 };
	const store = createOwnPresenceStore({
		save: (status, rooms) =>
			new Promise((finish) => {
				saves.push({ status, rooms, finish });
			}),
		onSaveFailed: (retry) => retries.push(retry),
		announce: (message) => announced.push(message.status),
		readHint: () => hint,
		writeHint: () => {},
		now: () => clock.now,
	});
	store.setViewer("Me");
	return { store, saves, announced, retries, clock };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("own presence store", () => {
	test("shows a choice at once and tells other tabs once it is saved", async () => {
		const { store, saves, announced } = setup();
		const done = store.choose("dnd");
		expect(store.getSnapshot().status).toBe("dnd");
		await flush();
		expect(announced).toEqual([]);
		saves[0]?.finish(true);
		await done;
		expect(announced).toEqual(["dnd"]);
	});

	test("goes back and offers a retry when saving fails", async () => {
		const { store, saves, retries } = setup("away");
		const done = store.choose("offline");
		await flush();
		saves[0]?.finish(false);
		await done;
		expect(store.getSnapshot().status).toBe("away");

		retries[0]?.();
		expect(store.getSnapshot().status).toBe("offline");
	});

	test("ignores server replies asked for before the change", async () => {
		const { store, saves, clock } = setup();
		const done = store.choose("offline");
		store.applyServerStatus("online", clock.now + 1);
		expect(store.getSnapshot().status).toBe("offline");

		await flush();
		clock.now = 2_000;
		saves[0]?.finish(true);
		await done;
		store.applyServerStatus("online", 1_500);
		expect(store.getSnapshot().status).toBe("offline");
		store.applyServerStatus("away", 2_500);
		expect(store.getSnapshot().status).toBe("away");
	});

	test("saves quick picks in order and keeps the last one", async () => {
		const { store, saves } = setup();
		store.choose("away");
		const done = store.choose("dnd");
		await flush();
		expect(saves.map((save) => save.status)).toEqual(["away"]);
		saves[0]?.finish(false);
		await flush();
		expect(store.getSnapshot().status).toBe("dnd");
		saves[1]?.finish(true);
		await done;
		expect(store.getSnapshot().status).toBe("dnd");
	});

	test("idle changes never overwrite a chosen status", () => {
		const { store } = setup("dnd");
		store.setAutoState("away");
		expect(store.getSnapshot()).toEqual({
			handle: "me",
			status: "dnd",
			autoState: "away",
		});
	});

	test("follows other tabs of the same person only", () => {
		const { store } = setup();
		store.applyFromOtherTab({ handle: "someone", status: "away" });
		expect(store.getSnapshot().status).toBe("online");
		store.applyFromOtherTab({ handle: "me", status: "away" });
		expect(store.getSnapshot().status).toBe("away");
	});

	test("sends the title pages that are open", async () => {
		const { store, saves } = setup();
		const leave = store.registerListingRoom("listing:movie:1");
		store.choose("away");
		await flush();
		expect(saves[0]?.rooms).toEqual(["listing:movie:1"]);
		leave();
	});

	test("guests can't choose", async () => {
		const { store, saves } = setup();
		store.setViewer(null);
		await store.choose("away");
		expect(saves).toEqual([]);
		expect(store.getSnapshot().status).toBe("online");
	});
});
