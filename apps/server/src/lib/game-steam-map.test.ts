import { describe, expect, test } from "bun:test";
import {
	mapOwnSteamReview,
	mapSteamAppDetails,
	resolveGameTrailerUrl,
} from "./game-steam-map";

describe("mapSteamAppDetails", () => {
	test("maps price, requirements, dlc, and achievements", () => {
		const result = mapSteamAppDetails(
			{
				price_overview: {
					currency: "USD",
					initial: 1999,
					final: 999,
					discount_percent: 50,
				},
				pc_requirements: { minimum: "Windows 10" },
				dlc: [{ name: "Season Pass" }, { name: "Cosmetic Pack" }],
				achievements: {
					highlighted: [
						{
							name: "First Steps",
							description: "Start the game",
							icon: "https://cdn.example/icon.jpg",
						},
					],
				},
			},
			"us",
		);

		expect(result.price).toEqual({
			currency: "USD",
			initialCents: 1999,
			finalCents: 999,
			discountPercent: 50,
		});
		expect(result.requirements).toEqual({ minimum: "Windows 10" });
		expect(result.dlc).toEqual(["Season Pass", "Cosmetic Pack"]);
		expect(result.achievements).toEqual([
			{
				name: "First Steps",
				description: "Start the game",
				icon: "https://cdn.example/icon.jpg",
			},
		]);
	});
});

describe("mapOwnSteamReview", () => {
	const reviews = {
		reviews: [
			{
				recommendationid: "111",
				review: "Great game",
				author: { steamid: "999" },
			},
			{
				recommendationid: "222",
				review: "Mine",
				author: { steamid: "12345" },
			},
		],
	};

	test("returns the matching patron review", () => {
		expect(mapOwnSteamReview(reviews, "12345")).toEqual({
			recommendationId: "222",
			body: "Mine",
		});
	});

	test("returns null when the patron has no review on the page", () => {
		expect(mapOwnSteamReview(reviews, "00000")).toBeNull();
	});
});

describe("resolveGameTrailerUrl", () => {
	test("prefers the first Steam movie webm max URL", () => {
		expect(
			resolveGameTrailerUrl(
				{
					movies: [{ webm: { max: "https://cdn.steam/video.webm" } }],
				},
				"igdb-video-9",
			),
		).toBe("https://cdn.steam/video.webm");
	});

	test("falls back to the IGDB video id when Steam has no movie", () => {
		expect(resolveGameTrailerUrl({}, "igdb-video-9")).toBe("igdb-video-9");
		expect(resolveGameTrailerUrl({ movies: [] }, "igdb-video-9")).toBe(
			"igdb-video-9",
		);
	});
});
