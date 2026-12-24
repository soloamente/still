import { describe, expect, test } from "bun:test";

import type { PatronActivityState } from "./patron-activity-tracker";
import { createPresenceHeartbeatScheduler } from "./presence-heartbeat-scheduler";

describe("createPresenceHeartbeatScheduler", () => {
	test("active posts immediately", async () => {
		const posts: PatronActivityState[] = [];
		const scheduler = createPresenceHeartbeatScheduler(
			() => "active",
			async (state) => {
				posts.push(state);
				return true;
			},
			50,
		);

		scheduler.onActivityChange("active");
		expect(posts).toEqual(["active"]);
		scheduler.dispose();
	});

	test("away debounces until state settles", async () => {
		const posts: PatronActivityState[] = [];
		let state: PatronActivityState = "away";
		const scheduler = createPresenceHeartbeatScheduler(
			() => state,
			async (next) => {
				posts.push(next);
				return true;
			},
			40,
		);

		scheduler.onActivityChange("away");
		expect(posts).toEqual([]);

		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(posts).toEqual(["away"]);

		state = "active";
		scheduler.onActivityChange("away");
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(posts).toEqual(["away"]);

		scheduler.dispose();
	});

	test("away debounce cancelled when active returns quickly", async () => {
		const posts: PatronActivityState[] = [];
		let state: PatronActivityState = "away";
		const scheduler = createPresenceHeartbeatScheduler(
			() => state,
			async (next) => {
				posts.push(next);
				return true;
			},
			40,
		);

		scheduler.onActivityChange("away");
		state = "active";
		scheduler.onActivityChange("active");

		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(posts).toEqual(["active"]);

		scheduler.dispose();
	});

	test("tick reinforces away only once per away interval", async () => {
		const posts: PatronActivityState[] = [];
		let nowMs = 0;
		const scheduler = createPresenceHeartbeatScheduler(
			() => "away",
			async (next) => {
				posts.push(next);
				return true;
			},
			40,
			{ awayReinforceMs: 120_000, now: () => nowMs },
		);

		await scheduler.tick();
		expect(posts).toEqual(["away"]);

		// 25s ticks inside the interval stay silent.
		nowMs = 25_000;
		await scheduler.tick();
		nowMs = 100_000;
		await scheduler.tick();
		expect(posts).toEqual(["away"]);

		nowMs = 120_000;
		await scheduler.tick();
		expect(posts).toEqual(["away", "away"]);

		scheduler.dispose();
	});

	test("tick keeps posting active on every beat", async () => {
		const posts: PatronActivityState[] = [];
		const scheduler = createPresenceHeartbeatScheduler(
			() => "active",
			async (next) => {
				posts.push(next);
				return true;
			},
			40,
			{ awayReinforceMs: 120_000, now: () => 0 },
		);

		await scheduler.tick();
		await scheduler.tick();
		expect(posts).toEqual(["active", "active"]);

		scheduler.dispose();
	});
});
