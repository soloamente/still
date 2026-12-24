import { describe, expect, test } from "bun:test";
import {
	mapIgdbMultiplayer,
	mapIgdbRelated,
	mapIgdbSimilar,
	parseSteamMetacritic,
	parseSteamReviewSummary,
} from "./game-detail-extras";
import { reviewExcerpt } from "./game-friends-played";

describe("Steam critics", () => {
	test("reads the review verdict and percent", () => {
		expect(
			parseSteamReviewSummary({
				query_summary: {
					review_score_desc: "Overwhelmingly Positive",
					total_positive: 960,
					total_reviews: 1000,
				},
			}),
		).toEqual({
			label: "Overwhelmingly Positive",
			positivePercent: 96,
			total: 1000,
		});
	});

	test("too few reviews is not a verdict", () => {
		expect(
			parseSteamReviewSummary({
				query_summary: {
					review_score_desc: "3 user reviews",
					total_positive: 3,
					total_reviews: 3,
				},
			}),
		).toBeNull();
		expect(parseSteamReviewSummary(null)).toBeNull();
	});

	test("reads Metacritic and keeps only https links", () => {
		expect(
			parseSteamMetacritic(
				{ "10": { data: { metacritic: { score: 88, url: "https://mc/x" } } } },
				10,
			),
		).toEqual({ score: 88, url: "https://mc/x" });
		expect(
			parseSteamMetacritic(
				{ "10": { data: { metacritic: { score: 88, url: "http://mc/x" } } } },
				10,
			),
		).toEqual({ score: 88, url: null });
	});
});

describe("IGDB mapping", () => {
	test("summarises multiplayer modes", () => {
		expect(
			mapIgdbMultiplayer([
				{ onlinecoop: true, onlinecoopmax: 4 },
				{ splitscreen: true, offlinemax: 2 },
			]),
		).toEqual({
			onlineCoop: true,
			localCoop: false,
			splitscreen: true,
			lanCoop: false,
			dropIn: false,
			campaignCoop: false,
			onlineMax: 4,
			localMax: 2,
		});
		expect(mapIgdbMultiplayer([{}])).toBeNull();
	});

	test("related games are oldest first with covers", () => {
		expect(
			mapIgdbRelated([
				{ id: 2, name: "Blood and Wine", first_release_date: 1464048000 },
				{
					id: 1,
					name: "Hearts of Stone",
					first_release_date: 1444694400,
					cover: { image_id: "abc" },
				},
				{ name: "No id" },
			]),
		).toEqual([
			{
				igdbId: 1,
				title: "Hearts of Stone",
				year: 2015,
				coverUrl:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/abc.jpg",
			},
			{ igdbId: 2, title: "Blood and Wine", year: 2016, coverUrl: null },
		]);
	});
});

describe("mapIgdbSimilar", () => {
	test("keeps IGDB's order and drops erotic or coverless games", () => {
		const cover = { image_id: "co1" };
		expect(
			mapIgdbSimilar([
				{ id: 2, name: "Newer", first_release_date: 1645747200, cover },
				{ id: 1, name: "Older", first_release_date: 1431993600, cover },
				{ id: 3, name: "Adult", cover, themes: [{ name: "Erotic" }] },
				{ id: 4, name: "No art" },
			]).map((game) => game.igdbId),
		).toEqual([2, 1]);
	});
});

describe("reviewExcerpt", () => {
	test("keeps mention titles and trims long text at a word", () => {
		expect(reviewExcerpt("Better than @[Witcher 2](/games/478)! **Wow**")).toBe(
			"Better than Witcher 2! Wow",
		);
		const long = reviewExcerpt("word ".repeat(100));
		expect(long.endsWith("…")).toBe(true);
		expect(long.length).toBeLessThanOrEqual(281);
	});
});
