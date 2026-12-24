import { describe, expect, test } from "bun:test";

import {
	igdbHeroArtUrl,
	igdbPosterDisplayUrl,
	isIgdbCdnUrl,
	isSteamCdnUrl,
} from "./igdb-image-url";

describe("isIgdbCdnUrl", () => {
	test("detects IGDB cover and screenshot URLs", () => {
		expect(
			isIgdbCdnUrl(
				"https://images.igdb.com/igdb/image/upload/t_cover_big/co2lbd.jpg",
			),
		).toBe(true);
		expect(
			isIgdbCdnUrl(
				"https://images.igdb.com/igdb/image/upload/t_screenshot_huge/abc.jpg",
			),
		).toBe(true);
	});

	test("upgrades small covers to the retina size and leaves screenshots", () => {
		expect(
			igdbPosterDisplayUrl(
				"https://images.igdb.com/igdb/image/upload/t_cover_big/co2lbd.jpg",
			),
		).toBe(
			"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co2lbd.jpg",
		);
		expect(
			igdbPosterDisplayUrl(
				"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co2lbd.jpg",
			),
		).toBe(
			"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co2lbd.jpg",
		);
		expect(
			igdbPosterDisplayUrl(
				"https://images.igdb.com/igdb/image/upload/t_screenshot_huge/abc.jpg",
			),
		).toBe(
			"https://images.igdb.com/igdb/image/upload/t_screenshot_huge/abc.jpg",
		);
	});

	test("rejects other hosts and empty values", () => {
		expect(isIgdbCdnUrl(null)).toBe(false);
		expect(isIgdbCdnUrl("")).toBe(false);
		expect(isIgdbCdnUrl("https://image.tmdb.org/t/p/w342/abc.jpg")).toBe(false);
		expect(isIgdbCdnUrl("/local/poster.jpg")).toBe(false);
	});
});

describe("igdbHeroArtUrl", () => {
	const base = "https://images.igdb.com/igdb/image/upload";

	test("upgrades screenshots and covers to the 1080p size", () => {
		expect(igdbHeroArtUrl(`${base}/t_screenshot_huge/abc.jpg`)).toBe(
			`${base}/t_1080p/abc.jpg`,
		);
		expect(igdbHeroArtUrl(`${base}/t_screenshot_med/abc.jpg`)).toBe(
			`${base}/t_1080p/abc.jpg`,
		);
		expect(igdbHeroArtUrl(`${base}/t_cover_big_2x/co2lbd.jpg`)).toBe(
			`${base}/t_1080p/co2lbd.jpg`,
		);
	});

	test("leaves 1080p, original and other hosts alone", () => {
		expect(igdbHeroArtUrl(`${base}/t_1080p/abc.jpg`)).toBe(
			`${base}/t_1080p/abc.jpg`,
		);
		expect(igdbHeroArtUrl(`${base}/t_original/abc.jpg`)).toBe(
			`${base}/t_original/abc.jpg`,
		);
		const steam =
			"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/ss_1.1920x1080.jpg";
		expect(igdbHeroArtUrl(steam)).toBe(steam);
	});
});

describe("isSteamCdnUrl", () => {
	test("detects Steam CDN hosts only", () => {
		expect(
			isSteamCdnUrl(
				"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/ss_1.1920x1080.jpg?t=1",
			),
		).toBe(true);
		expect(isSteamCdnUrl("https://evilsteamstatic.com/a.jpg")).toBe(false);
		expect(
			isSteamCdnUrl("https://images.igdb.com/igdb/image/upload/t_1080p/a.jpg"),
		).toBe(false);
		expect(isSteamCdnUrl(null)).toBe(false);
	});
});
