import { describe, expect, test } from "bun:test";
import {
	buildGameAchievementsPayload,
	parseSteamAchievementSchema,
	parseSteamGlobalPercentages,
	parseSteamPlayerAchievements,
	type SteamAchievementDefinition,
} from "./game-steam-achievements";

describe("parseSteamAchievementSchema", () => {
	test("reads names, hidden flag and https icons", () => {
		const list = parseSteamAchievementSchema({
			game: {
				availableGameStats: {
					achievements: [
						{
							name: "LILAC",
							displayName: "Lilac and Gooseberries",
							hidden: 1,
							icon: "http://cdn.example/a.jpg",
							icongray: "https://cdn.example/a-gray.jpg",
						},
						{ name: "WOLF", displayName: "", description: "Howl" },
						{ displayName: "No api name" },
					],
				},
			},
		});
		expect(list).toEqual([
			{
				apiName: "LILAC",
				name: "Lilac and Gooseberries",
				description: null,
				iconUrl: "https://cdn.example/a.jpg",
				iconGrayUrl: "https://cdn.example/a-gray.jpg",
				hidden: true,
			},
			{
				apiName: "WOLF",
				name: "WOLF",
				description: "Howl",
				iconUrl: null,
				iconGrayUrl: null,
				hidden: false,
			},
		]);
	});

	test("a game with no stats has no achievements", () => {
		expect(parseSteamAchievementSchema({ game: {} })).toEqual([]);
	});
});

describe("parseSteamGlobalPercentages", () => {
	test("accepts Steam's string percents and clamps them", () => {
		const map = parseSteamGlobalPercentages({
			achievementpercentages: {
				achievements: [
					{ name: "A", percent: "60.3" },
					{ name: "B", percent: 101 },
					{ name: "C", percent: "nope" },
				],
			},
		});
		expect([...map]).toEqual([
			["A", 60.3],
			["B", 100],
		]);
	});
});

describe("parseSteamPlayerAchievements", () => {
	test("keeps only unlocked achievements with their time", () => {
		expect(
			parseSteamPlayerAchievements(200, {
				playerstats: {
					success: true,
					achievements: [
						{ apiname: "A", achieved: 1, unlocktime: 1_700_000_000 },
						{ apiname: "B", achieved: 0, unlocktime: 0 },
					],
				},
			}),
		).toEqual({ kind: "ok", unlocked: { A: 1_700_000_000 } });
	});

	test("maps Steam's error answers", () => {
		expect(
			parseSteamPlayerAchievements(403, {
				playerstats: { error: "Profile is not public", success: false },
			}),
		).toEqual({ kind: "forbidden" });
		expect(
			parseSteamPlayerAchievements(400, {
				playerstats: { error: "Requested app has no stats", success: false },
			}),
		).toEqual({ kind: "no_stats" });
		expect(parseSteamPlayerAchievements(500, null)).toEqual({
			kind: "unavailable",
		});
	});
});

describe("buildGameAchievementsPayload", () => {
	const defs: SteamAchievementDefinition[] = [
		{
			apiName: "RARE",
			name: "Rare",
			description: "Secret ending",
			iconUrl: null,
			iconGrayUrl: null,
			hidden: true,
			globalPercent: 2.1,
		},
		{
			apiName: "COMMON",
			name: "Common",
			description: "Finish the tutorial",
			iconUrl: null,
			iconGrayUrl: null,
			hidden: false,
			globalPercent: 90,
		},
	];

	test("sorts common first, counts unlocks and dates them", () => {
		const payload = buildGameAchievementsPayload({
			definitions: defs,
			viewerState: "ok",
			unlocked: { COMMON: 1_700_000_000 },
		});
		expect(payload.items.map((item) => item.apiName)).toEqual([
			"COMMON",
			"RARE",
		]);
		expect(payload.items[0]?.unlockedAt).toBe(
			new Date(1_700_000_000 * 1000).toISOString(),
		);
		expect(payload.viewer).toEqual({ state: "ok", unlockedCount: 1 });
		expect(payload.total).toBe(2);
	});

	test("hides a hidden achievement's description until it is unlocked", () => {
		const locked = buildGameAchievementsPayload({
			definitions: defs,
			viewerState: "signed_out",
			unlocked: null,
		});
		expect(locked.items.find((i) => i.apiName === "RARE")?.description).toBe(
			null,
		);
		const unlocked = buildGameAchievementsPayload({
			definitions: defs,
			viewerState: "ok",
			unlocked: { RARE: 1 },
		});
		expect(unlocked.items.find((i) => i.apiName === "RARE")?.description).toBe(
			"Secret ending",
		);
	});

	test("no definitions means not available", () => {
		expect(
			buildGameAchievementsPayload({
				definitions: null,
				viewerState: "not_connected",
				unlocked: null,
			}),
		).toEqual({
			available: false,
			total: 0,
			items: [],
			viewer: { state: "not_connected", unlockedCount: 0 },
		});
	});
});
