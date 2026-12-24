import { beforeEach, describe, expect, test } from "bun:test";

import type { ListingPresenceRedis } from "./listing-presence";
import {
	fetchPresenceStatus,
	fetchPresenceStatuses,
	pickShownOccupants,
	savePresenceStatus,
} from "./presence-status";

/** One in-memory hash; the room methods are never used for a chosen status. */
function fakeRedis(): ListingPresenceRedis {
	const hash = new Map<string, string>();
	return {
		hset: async (_key: string, values: Record<string, string>) => {
			for (const [field, value] of Object.entries(values)) {
				hash.set(field, value);
			}
		},
		hdel: async (_key: string, field: string) => hash.delete(field),
		hmget: async (_key: string, ...fields: string[]) =>
			Object.fromEntries(
				fields.map((field) => [field, hash.get(field) ?? null]),
			),
	} as unknown as ListingPresenceRedis;
}

describe("chosen status storage", () => {
	let redis: ListingPresenceRedis;

	beforeEach(() => {
		redis = fakeRedis();
	});

	test("keeps a choice until it changes back to online", async () => {
		expect(await fetchPresenceStatus(redis, "usr_a")).toBe("online");
		expect(await savePresenceStatus(redis, "usr_a", "dnd")).toBe(true);
		expect(await fetchPresenceStatus(redis, "usr_a")).toBe("dnd");
		await savePresenceStatus(redis, "usr_a", "online");
		expect(await fetchPresenceStatus(redis, "usr_a")).toBe("online");
	});

	test("reads several people at once", async () => {
		await savePresenceStatus(redis, "usr_a", "offline");
		const statuses = await fetchPresenceStatuses(redis, ["usr_a", "usr_b"]);
		expect(statuses.get("usr_a")).toBe("offline");
		expect(statuses.get("usr_b") ?? "online").toBe("online");
	});

	test("reports when there is nowhere to save", async () => {
		expect(await savePresenceStatus(null, "usr_a", "away")).toBe(false);
		expect(await fetchPresenceStatus(null, "usr_a")).toBe("online");
	});
});

describe("pickShownOccupants", () => {
	test("leaves out people appearing offline, so counts drop too", () => {
		expect(
			pickShownOccupants(
				"me",
				["me", "hidden", "friend"],
				new Map([["hidden", "offline"]]),
			),
		).toEqual(["me", "friend"]);
	});

	test("keeps the viewer's own row while they appear offline", () => {
		expect(
			pickShownOccupants("me", ["me"], new Map([["me", "offline"]])),
		).toEqual(["me"]);
	});
});
