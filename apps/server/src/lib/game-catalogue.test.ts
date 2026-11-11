import { describe, expect, test } from "bun:test";
import { isEsrbAdultsOnly, sortGames } from "./game-catalogue";

const now = new Date("2026-11-12T00:00:00.000Z");

describe("isEsrbAdultsOnly", () => {
	test("ESRB AO is adults-only", () => {
		expect(isEsrbAdultsOnly([{ board: "ESRB", label: "AO" }])).toBe(true);
	});

	test("Mature and PEGI 18 stay visible", () => {
		expect(isEsrbAdultsOnly([{ board: "ESRB", label: "M" }])).toBe(false);
		expect(isEsrbAdultsOnly([{ board: "PEGI", label: "18" }])).toBe(false);
	});
});

describe("sortGames", () => {
	const rows = [
		{ igdbId: 1, popularity: 10, releaseDate: "2026-12-01" },
		{ igdbId: 2, popularity: 50, releaseDate: "2020-01-01" },
		{ igdbId: 3, popularity: 5, releaseDate: "2026-11-01" },
	];

	test("popular is highest popularity first", () => {
		expect(sortGames("popular", rows, now).map((row) => row.igdbId)).toEqual([
			2, 1, 3,
		]);
	});

	test("latest drops unreleased games and puts the newest first", () => {
		expect(sortGames("latest", rows, now).map((row) => row.igdbId)).toEqual([
			3, 2,
		]);
	});

	test("upcoming keeps future dates, soonest first", () => {
		expect(sortGames("upcoming", rows, now).map((row) => row.igdbId)).toEqual([
			1,
		]);
	});
});
