import { expect, test } from "bun:test";

import { type QuotaCounter, spendQuota } from "./patron-quota";

const windows = [{ name: "minute", limit: 2, windowMs: 60_000 }];

function fakeRedis(): QuotaCounter {
	const counts = new Map<string, number>();
	return {
		incr: async (key) => {
			const next = (counts.get(key) ?? 0) + 1;
			counts.set(key, next);
			return next;
		},
		expire: async () => 1,
	};
}

test("stops at the limit, per key, and starts again in the next window", async () => {
	const redis = fakeRedis();
	const at = (now: number, key = "a") =>
		spendQuota(key, windows, { redis, now });
	expect(await at(0)).toBe(true);
	expect(await at(1)).toBe(true);
	expect(await at(2)).toBe(false);
	expect(await at(3, "b")).toBe(true);
	expect(await at(60_000)).toBe(true);
});

test("still limits when Redis is missing or failing", async () => {
	const broken: QuotaCounter = {
		incr: async () => {
			throw new Error("down");
		},
		expire: async () => 1,
	};
	for (const [key, redis] of [
		["quota-none", null],
		["quota-broken", broken],
	] as const) {
		expect(await spendQuota(key, windows, { redis })).toBe(true);
		expect(await spendQuota(key, windows, { redis })).toBe(true);
		expect(await spendQuota(key, windows, { redis })).toBe(false);
	}
});
