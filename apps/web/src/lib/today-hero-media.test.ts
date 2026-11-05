import { describe, expect, test } from "bun:test";

import { readTodayHeroMedia, writeTodayHeroMedia } from "./today-hero-media";

function memory() {
	const map = new Map<string, string>();
	return {
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => {
			map.set(key, value);
		},
		removeItem: (key: string) => {
			map.delete(key);
		},
	};
}

describe("today hero media", () => {
	test("missing and unknown values are both", () => {
		const storage = memory();
		expect(readTodayHeroMedia(storage)).toBe("both");
		storage.setItem("still:today-hero-media:v1", "nope");
		expect(readTodayHeroMedia(storage)).toBe("both");
	});

	test("films and shows round-trip", () => {
		const storage = memory();
		writeTodayHeroMedia("shows", storage);
		expect(readTodayHeroMedia(storage)).toBe("shows");
		writeTodayHeroMedia("films", storage);
		expect(readTodayHeroMedia(storage)).toBe("films");
	});
});
