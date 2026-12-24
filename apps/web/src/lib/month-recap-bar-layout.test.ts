import { describe, expect, test } from "bun:test";
import {
	arrangeCenterOut,
	barHeightRatio,
	columnFade,
	rankOrdinal,
	rankTone,
} from "./month-recap-bar-layout";

const ranks = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ rank: i + 1 }));

describe("arrangeCenterOut", () => {
	test("1st in the middle, 2nd left, 3rd right, fanning outward", () => {
		expect(arrangeCenterOut(ranks(9)).map((e) => e?.rank)).toEqual([
			8, 6, 4, 2, 1, 3, 5, 7, 9,
		]);
	});
	test("even boards get an empty right slot so 1st stays centered", () => {
		const rankOf = (e: { rank: number } | null) => e?.rank ?? null;
		expect(arrangeCenterOut([{ rank: 2 }, { rank: 1 }]).map(rankOf)).toEqual([
			2,
			1,
			null,
		]);
		expect(arrangeCenterOut(ranks(4)).map(rankOf)).toEqual([4, 2, 1, 3, null]);
		expect(arrangeCenterOut([{ rank: 1 }]).map(rankOf)).toEqual([1]);
		expect(arrangeCenterOut([])).toEqual([]);
	});

	test("always an odd column count with 1st in the middle", () => {
		for (let n = 1; n <= 9; n++) {
			const columns = arrangeCenterOut(ranks(n));
			expect(columns.length % 2).toBe(1);
			expect(columns[(columns.length - 1) / 2]?.rank).toBe(1);
		}
	});
});

describe("barHeightRatio", () => {
	test("leader fills the column; small counts stay visible", () => {
		expect(barHeightRatio(37, 37)).toBe(1);
		expect(barHeightRatio(1, 37)).toBeGreaterThanOrEqual(0.16);
		expect(barHeightRatio(28, 37)).toBeGreaterThan(barHeightRatio(14, 37));
		expect(barHeightRatio(0, 0)).toBe(0.16);
	});
});

describe("rankTone / rankOrdinal / columnFade", () => {
	test("medal tones for the podium, neutral after", () => {
		expect([1, 2, 3, 4].map(rankTone)).toEqual([
			"gold",
			"silver",
			"bronze",
			"neutral",
		]);
	});
	test("ordinals", () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(rankOrdinal)).toEqual([
			"1st",
			"2nd",
			"3rd",
			"4th",
			"11th",
			"12th",
			"13th",
			"21st",
			"22nd",
		]);
	});
	test("bar washes fade a step per slot away from 1st", () => {
		expect(columnFade(0)).toBe(1);
		expect(columnFade(1)).toBeCloseTo(0.85);
		expect(columnFade(-1)).toBeCloseTo(0.85);
		expect(columnFade(2)).toBeCloseTo(0.7);
		expect(columnFade(4)).toBeCloseTo(0.4);
		expect(columnFade(6)).toBeCloseTo(0.4);
	});
});
