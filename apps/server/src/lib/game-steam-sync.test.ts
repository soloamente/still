import { describe, expect, test } from "bun:test";
import {
	buildSteamSyncSummary,
	planSteamWishlistImport,
	readSteamSyncSummary,
	steamAppIdsToResolve,
} from "./game-steam-sync";
import {
	parseSteamOwnedGamesResponse,
	parseSteamWishlistResponse,
} from "./game-steam-web-api";

const NOW = new Date("2026-11-27T12:00:00Z");

describe("parseSteamWishlistResponse", () => {
	test("reads app ids and added dates", () => {
		const result = parseSteamWishlistResponse({
			response: {
				items: [
					{ appid: 570, priority: 1, date_added: 1_700_000_000 },
					{ appid: 730, priority: 0 },
					{ appid: "bad" },
				],
			},
		});
		expect(result).toEqual({
			kind: "ok",
			items: [
				{ appId: 570, addedAt: new Date(1_700_000_000 * 1000) },
				{ appId: 730, addedAt: null },
			],
		});
	});

	test("an empty response object means private (or nothing public)", () => {
		expect(parseSteamWishlistResponse({ response: {} })).toEqual({
			kind: "private",
		});
	});

	test("an unreadable reply is unavailable", () => {
		expect(parseSteamWishlistResponse([])).toEqual({ kind: "unavailable" });
		expect(parseSteamWishlistResponse({})).toEqual({ kind: "unavailable" });
	});
});

describe("parseSteamOwnedGamesResponse", () => {
	test("reads playtime and last played", () => {
		const result = parseSteamOwnedGamesResponse({
			response: {
				game_count: 2,
				games: [
					{
						appid: 10,
						playtime_forever: 125,
						rtime_last_played: 1_700_000_000,
					},
					{ appid: 20, playtime_forever: 0, rtime_last_played: 0 },
				],
			},
		});
		expect(result).toEqual({
			kind: "ok",
			items: [
				{
					appId: 10,
					playtimeMinutes: 125,
					lastPlayedAt: new Date(1_700_000_000 * 1000),
				},
				{ appId: 20, playtimeMinutes: 0, lastPlayedAt: null },
			],
		});
	});

	test("no game_count means the profile's game details are private", () => {
		expect(parseSteamOwnedGamesResponse({ response: {} })).toEqual({
			kind: "private",
		});
	});

	test("a public empty library is ok with no games", () => {
		expect(
			parseSteamOwnedGamesResponse({ response: { game_count: 0 } }),
		).toEqual({ kind: "ok", items: [] });
	});
});

describe("planSteamWishlistImport", () => {
	const base = {
		seenAppIds: new Set<number>(),
		loggedGameIds: new Set<number>(),
		wishlistedGameIds: new Set<number>(),
		now: NOW,
	};

	test("adds matched games and remembers their app ids", () => {
		const addedAt = new Date("2025-01-01T00:00:00Z");
		const plan = planSteamWishlistImport({
			...base,
			wishlist: [
				{ appId: 1, addedAt },
				{ appId: 2, addedAt: null },
			],
			appToGame: new Map([
				[1, 100],
				[2, 200],
			]),
		});
		expect(plan.toInsert).toEqual([
			{ gameId: 100, addedAt },
			{ gameId: 200, addedAt: NOW },
		]);
		expect(plan.newlySeenAppIds).toEqual([1, 2]);
		expect(plan.unmatchedCount).toBe(0);
	});

	test("never re-adds an app a previous sync already brought in", () => {
		const plan = planSteamWishlistImport({
			...base,
			seenAppIds: new Set([1]),
			wishlist: [{ appId: 1, addedAt: null }],
			appToGame: new Map([[1, 100]]),
		});
		expect(plan.toInsert).toEqual([]);
		expect(plan.newlySeenAppIds).toEqual([]);
	});

	test("unmatched apps are counted and not marked seen", () => {
		const plan = planSteamWishlistImport({
			...base,
			wishlist: [{ appId: 9, addedAt: null }],
			appToGame: new Map(),
		});
		expect(plan.unmatchedCount).toBe(1);
		expect(plan.newlySeenAppIds).toEqual([]);
	});

	test("skips games already logged or saved, and dedupes two apps of one game", () => {
		const plan = planSteamWishlistImport({
			...base,
			loggedGameIds: new Set([100]),
			wishlistedGameIds: new Set([200]),
			wishlist: [
				{ appId: 1, addedAt: null },
				{ appId: 2, addedAt: null },
				{ appId: 3, addedAt: null },
				{ appId: 4, addedAt: null },
			],
			appToGame: new Map([
				[1, 100],
				[2, 200],
				[3, 300],
				[4, 300],
			]),
		});
		expect(plan.toInsert.map((row) => row.gameId)).toEqual([300]);
		expect(plan.newlySeenAppIds).toEqual([1, 2, 3, 4]);
	});
});

describe("steamAppIdsToResolve", () => {
	test("skips seen apps, puts newest adds first, and caps the count", () => {
		const ids = steamAppIdsToResolve({
			wishlist: [
				{ appId: 1, addedAt: new Date("2024-01-01") },
				{ appId: 2, addedAt: new Date("2026-01-01") },
				{ appId: 3, addedAt: new Date("2025-01-01") },
				{ appId: 4, addedAt: null },
			],
			seenAppIds: new Set([3]),
			limit: 2,
		});
		expect(ids).toEqual([2, 1]);
	});
});

describe("sync summary", () => {
	test("builds counts from the reads and the plan", () => {
		const summary = buildSteamSyncSummary({
			wishlist: { kind: "ok", items: [{ appId: 1, addedAt: null }] },
			library: { kind: "not_configured" },
			plan: { toInsert: [], newlySeenAppIds: [], unmatchedCount: 1 },
			insertedCount: 0,
		});
		expect(summary).toEqual({
			wishlist: "ok",
			wishlistTotal: 1,
			wishlistAdded: 0,
			wishlistUnmatched: 1,
			library: "not_configured",
			libraryCount: 0,
		});
	});

	test("reads stored JSON defensively", () => {
		expect(readSteamSyncSummary(null)).toBeNull();
		expect(
			readSteamSyncSummary({ wishlist: "weird", wishlistAdded: -2 }),
		).toEqual({
			wishlist: "unavailable",
			wishlistTotal: 0,
			wishlistAdded: 0,
			wishlistUnmatched: 0,
			library: "unavailable",
			libraryCount: 0,
		});
	});
});
