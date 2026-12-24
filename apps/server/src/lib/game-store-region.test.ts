import { describe, expect, test } from "bun:test";

import {
	readExplicitGameStoreRegionPref,
	readGameStoreRegionPref,
} from "./game-store-region";

describe("readGameStoreRegionPref", () => {
	test("the game store region wins over the watch region", () => {
		expect(
			readGameStoreRegionPref({
				gameStoreRegion: "de",
				catalogTmdbWatchRegion: "IT",
			}),
		).toBe("DE");
	});

	test("falls back to the watch region until a store region is set", () => {
		expect(readGameStoreRegionPref({ catalogTmdbWatchRegion: "IT" })).toBe(
			"IT",
		);
	});

	test("is null when neither is a two-letter country", () => {
		expect(readGameStoreRegionPref(null)).toBeNull();
		expect(
			readGameStoreRegionPref({
				gameStoreRegion: "xyz",
				catalogTmdbWatchRegion: "ALL",
			}),
		).toBeNull();
	});
});

describe("readExplicitGameStoreRegionPref", () => {
	test("ignores the watch region", () => {
		expect(
			readExplicitGameStoreRegionPref({ catalogTmdbWatchRegion: "IT" }),
		).toBeNull();
	});
});
