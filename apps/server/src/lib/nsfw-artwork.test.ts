import { describe, expect, test } from "bun:test";

import { isNsfwGame, isNsfwTmdbSummary, markNsfwRows } from "./nsfw-artwork";

describe("isNsfwTmdbSummary", () => {
	test("flags pornographic and softcore titles", () => {
		expect(isNsfwTmdbSummary({ adult: true })).toBe(true);
		expect(isNsfwTmdbSummary({ adult: false, softcore: true })).toBe(true);
	});

	test("leaves ordinary titles and missing flags alone", () => {
		expect(isNsfwTmdbSummary({ adult: false, softcore: false })).toBe(false);
		expect(isNsfwTmdbSummary({ adult: null })).toBe(false);
		expect(isNsfwTmdbSummary({})).toBe(false);
	});
});

describe("isNsfwGame", () => {
	test("flags the Erotic theme in any case, and ESRB Adults Only", () => {
		expect(isNsfwGame({ adultsOnly: false, themes: ["Erotic"] })).toBe(true);
		expect(isNsfwGame({ adultsOnly: false, themes: ["erotic"] })).toBe(true);
		expect(isNsfwGame({ adultsOnly: true, themes: [] })).toBe(true);
	});

	test("a violent or mature game is not NSFW", () => {
		expect(
			isNsfwGame({ adultsOnly: false, themes: ["Action", "Horror"] }),
		).toBe(false);
	});
});

describe("markNsfwRows", () => {
	test("adds the flag to every row and keeps the row as it was", () => {
		const rows = [
			{ id: 1, title: "Dune", adult: false },
			{ id: 2, title: "Young Mother", softcore: true },
		];
		expect(markNsfwRows(rows)).toEqual([
			{ id: 1, title: "Dune", adult: false, nsfw: false },
			{ id: 2, title: "Young Mother", softcore: true, nsfw: true },
		]);
		expect(rows[0]).not.toHaveProperty("nsfw");
	});

	test("flags titles our own catalogue already knows are adult", () => {
		const [row] = markNsfwRows([{ id: 7, adult: false }], new Set([7]));
		expect(row?.nsfw).toBe(true);
	});
});
