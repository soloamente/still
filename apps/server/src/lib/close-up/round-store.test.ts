import { describe, expect, test } from "bun:test";

import { addEntry, EMPTY_ROUND } from "./round";
import { createMemoryRedis, createRoundStore } from "./round-store";

const DATE = "2027-01-11";

describe("round store", () => {
	test("a new player has an empty round", async () => {
		const store = createRoundStore(createMemoryRedis());
		expect(await store.load(DATE, "t-aaaaaaaa")).toEqual(EMPTY_ROUND);
	});

	test("a saved round comes back, and the player is counted once", async () => {
		const store = createRoundStore(createMemoryRedis());
		const round = addEntry(EMPTY_ROUND, { kind: "skip" });
		await store.save(DATE, "t-aaaaaaaa", round);
		await store.save(DATE, "t-aaaaaaaa", round);
		expect(await store.load(DATE, "t-aaaaaaaa")).toEqual(round);
		expect(await store.players(DATE)).toEqual(["t-aaaaaaaa"]);
	});

	test("only one guess is handled at a time", async () => {
		const store = createRoundStore(createMemoryRedis());
		let release = () => {};
		const first = store.exclusively(DATE, "t-aaaaaaaa", async () => {
			await new Promise<void>((resolve) => {
				release = resolve;
			});
			return "first";
		});
		await Promise.resolve();
		expect(
			await store.exclusively(DATE, "t-aaaaaaaa", async () => "second"),
		).toBeNull();
		release();
		expect(await first).toBe("first");
		expect(
			await store.exclusively(DATE, "t-aaaaaaaa", async () => "third"),
		).toBe("third");
	});
});
