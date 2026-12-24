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
	test("prefers the highlighted Steam HLS trailer", () => {
		expect(
			resolveGameTrailerUrl(
				{
					movies: [
						{
							hls_h264:
								"https://video.akamai.steamstatic.com/a/hls_264_master.m3u8",
						},
						{
							hls_h264:
								"https://video.akamai.steamstatic.com/b/hls_264_master.m3u8",
							highlight: true,
						},
					],
				},
				"igdb-video-9",
			),
		).toBe("https://video.akamai.steamstatic.com/b/hls_264_master.m3u8");
	});

	test("uses the first HLS trailer when none is highlighted", () => {
		expect(
			resolveGameTrailerUrl(
				{
					movies: [
						{
							hls_h264:
								"https://video.akamai.steamstatic.com/a/hls_264_master.m3u8",
						},
					],
				},
				null,
			),
		).toBe("https://video.akamai.steamstatic.com/a/hls_264_master.m3u8");
	});

	test("falls back to the IGDB video id when Steam has no usable movie", () => {
		expect(resolveGameTrailerUrl({}, "igdb-video-9")).toBe("igdb-video-9");
		expect(
			resolveGameTrailerUrl(
				{ movies: [{ hls_h264: "http://bad.example/x.m3u8" }] },
				"igdb-video-9",
			),
		).toBe("igdb-video-9");
	});
});
