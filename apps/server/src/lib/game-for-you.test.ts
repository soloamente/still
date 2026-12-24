import { describe, expect, test } from "bun:test";
import {
	dailyPickIndex,
	dailyPicksFirst,
	type ForYouCandidate,
	likedSeedIds,
	pickSeedGames,
	scoreForYouCandidates,
	seedWeight,
	steamAppIdFromExternalGames,
} from "./game-for-you";

describe("seedWeight", () => {
	test("rating drives weight; finished and playing lift unrated logs", () => {
		expect(seedWeight({ rating: 90, status: "finished" })).toBeCloseTo(0.9);
		expect(seedWeight({ rating: null, status: "finished" })).toBeCloseTo(0.7);
		expect(seedWeight({ rating: null, status: "playing" })).toBeCloseTo(0.5);
		expect(seedWeight({ rating: null, status: "dropped" })).toBe(0);
		expect(seedWeight({ rating: 30, status: "dropped" })).toBe(0);
	});
});

describe("pickSeedGames", () => {
	test("keeps the strongest positive seeds, capped", () => {
		const seeds = pickSeedGames(
			[
				{ igdbId: 1, title: "A", rating: 95, status: "finished" },
				{ igdbId: 2, title: "B", rating: null, status: "dropped" },
				{ igdbId: 3, title: "C", rating: 60, status: "finished" },
				{ igdbId: 4, title: "D", rating: null, status: "playing" },
			],
			2,
		);
		expect(seeds.map((s) => s.igdbId)).toEqual([1, 3]);
	});
});

const candidate = (over: Partial<ForYouCandidate>): ForYouCandidate => ({
	igdbId: 100,
	title: "Game",
	genreIds: [],
	popularity: 0,
	...over,
});

describe("scoreForYouCandidates", () => {
	test("games similar to several loved seeds win; owned games are excluded", () => {
		const ranked = scoreForYouCandidates({
			seeds: [
				{ igdbId: 1, title: "Elden Ring", weight: 1, genreIds: [12] },
				{ igdbId: 2, title: "Hades", weight: 0.6, genreIds: [31] },
			],
			similarBySeed: new Map([
				[1, [100, 101, 1]],
				[2, [100, 102]],
			]),
			candidates: [
				candidate({ igdbId: 100, title: "Lies of P", genreIds: [12] }),
				candidate({
					igdbId: 101,
					title: "Nioh",
					genreIds: [12],
					popularity: 900,
				}),
				candidate({ igdbId: 102, title: "Dead Cells", genreIds: [31] }),
				candidate({ igdbId: 1, title: "Elden Ring" }),
			],
			ownedIds: new Set([1, 102]),
		});
		expect(ranked.map((r) => r.igdbId)).toEqual([100, 101]);
		expect(ranked[0]?.because).toBe("Elden Ring");
		expect(ranked[0]?.becauseIds).toEqual([1, 2]);
		expect(ranked[1]?.becauseIds).toEqual([1]);
	});

	test("popularity only breaks ties", () => {
		const ranked = scoreForYouCandidates({
			seeds: [{ igdbId: 1, title: "S", weight: 1, genreIds: [] }],
			similarBySeed: new Map([[1, [100, 101]]]),
			candidates: [
				candidate({ igdbId: 100, popularity: 10 }),
				candidate({ igdbId: 101, popularity: 50 }),
			],
			ownedIds: new Set(),
		});
		expect(ranked.map((r) => r.igdbId)).toEqual([101, 100]);
	});
});

describe("likedSeedIds", () => {
	const log = (igdbId: number, rating: number | null) => ({
		igdbId,
		title: "",
		rating,
		status: "finished" as const,
	});

	test("leaves out lukewarm games, keeps unrated ones", () => {
		expect(
			likedSeedIds([1, 2, 3], [log(1, 95), log(2, 60), log(3, null)]),
		).toEqual([1, 3]);
	});

	test("keeps one game when none was rated well", () => {
		expect(likedSeedIds([1, 2], [log(1, 60), log(2, 55)])).toEqual([1]);
	});
});

describe("dailyPickIndex", () => {
	test("stable for a day, within the top slice, 0 for tiny lists", () => {
		const a = dailyPickIndex("user-1", "2026-11-30", 12);
		expect(a).toBe(dailyPickIndex("user-1", "2026-11-30", 12));
		expect(a).toBeGreaterThanOrEqual(0);
		expect(a).toBeLessThan(12);
		expect(dailyPickIndex("user-1", "2026-11-30", 1)).toBe(0);
		expect(dailyPickIndex("user-1", "2026-11-30", 0)).toBe(0);
	});
});

describe("dailyPicksFirst", () => {
	test("moves the daily pick to the front and keeps the rest in order", () => {
		expect(dailyPicksFirst(["a", "b", "c", "d"], 2)).toEqual([
			"c",
			"a",
			"b",
			"d",
		]);
	});
	test("leaves the list alone for index 0 or out of range", () => {
		expect(dailyPicksFirst(["a", "b"], 0)).toEqual(["a", "b"]);
		expect(dailyPicksFirst(["a", "b"], 5)).toEqual(["a", "b"]);
	});
});

describe("steamAppIdFromExternalGames", () => {
	test("reads the Steam uid and skips other stores", () => {
		expect(
			steamAppIdFromExternalGames([
				{ external_game_source: 5, uid: "gog-123" },
				{ external_game_source: 1, uid: "1172470" },
			]),
		).toBe(1172470);
	});
	test("accepts the legacy category field", () => {
		expect(steamAppIdFromExternalGames([{ category: 1, uid: "620" }])).toBe(
			620,
		);
	});
	test("returns null without a valid Steam entry", () => {
		expect(
			steamAppIdFromExternalGames([{ external_game_source: 1, uid: "abc" }]),
		).toBeNull();
		expect(steamAppIdFromExternalGames(undefined)).toBeNull();
	});
});
