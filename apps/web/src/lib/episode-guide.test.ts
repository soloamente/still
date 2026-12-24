import { describe, expect, test } from "bun:test";

import {
	formatWatchTime,
	railWindow,
	scoreBarHeight,
	seasonProgress,
} from "./episode-guide";

describe("scoreBarHeight", () => {
	test("rises with the score and stays inside the graph", () => {
		const heights = [null, 2, 7, 8, 9, 10].map(scoreBarHeight);
		expect(heights).toEqual([...heights].sort((a, b) => a - b));
		expect(heights[0]).toBeGreaterThan(0);
		expect(heights.at(-1)).toBe(1);
	});
});

describe("railWindow", () => {
	const rail = { width: 1200, step: 304, gap: 16, count: 10 };
	test("counts the cards that fit whole", () => {
		expect(railWindow({ ...rail, scrollLeft: 0 })).toEqual({
			first: 0,
			fits: 4,
		});
	});
	test("settles on the nearest card while scrolling", () => {
		expect(railWindow({ ...rail, scrollLeft: 600 }).first).toBe(2);
	});
	test("always shows one card, and never points past the last", () => {
		expect(railWindow({ ...rail, width: 200, scrollLeft: 9999 })).toEqual({
			first: 9,
			fits: 1,
		});
		expect(railWindow({ ...rail, step: 0, scrollLeft: 0 }).first).toBe(0);
	});
});

test("formatWatchTime rounds to something you can plan around", () => {
	expect(formatWatchTime(0)).toBeNull();
	expect(formatWatchTime(45)).toBe("45 minutes");
	expect(formatWatchTime(60)).toBe("1 hour");
	expect(formatWatchTime(2930)).toBe("49 hours");
});

describe("seasonProgress", () => {
	const now = Date.parse("2026-12-23T12:00:00Z");
	const season = {
		season: 2,
		episodes: [
			{ episode: 1, airDate: "2026-12-01" },
			{ episode: 2, airDate: null },
			{ episode: 3, airDate: "2027-01-05" },
		],
	};

	test("counts only this season's watched episodes", () => {
		const keys = new Set(["2:1", "1:2", "12:1"]);
		expect(seasonProgress(season, keys, now)).toEqual({
			watched: 1,
			total: 3,
			unaired: 1,
		});
	});

	test("an episode already checked off is not waiting to air", () => {
		const keys = new Set(["2:1", "2:2", "2:3"]);
		expect(seasonProgress(season, keys, now)).toEqual({
			watched: 3,
			total: 3,
			unaired: 0,
		});
	});
});
