import { describe, expect, test } from "bun:test";

import {
	GAME_PRICE_SYNC_MAX_AGE_MS,
	parseGameCatalogueLimit,
	pricePayloadForWatchRegion,
	resolveGamePricePayloadAfterRefresh,
	shouldRefreshGameSteamPrice,
} from "./game-price-cache";

const samplePrice = {
	region: "us",
	price: {
		currency: "USD",
		initialCents: 5999,
		finalCents: 2999,
		discountPercent: 50,
	},
	requirements: { minimum: "Windows" },
	dlc: ["Expansion"],
	achievements: [{ name: "Win", description: "Win", icon: "https://x" }],
};

describe("shouldRefreshGameSteamPrice", () => {
	test("skips when there is no Steam app or watch region", () => {
		expect(
			shouldRefreshGameSteamPrice({
				steamAppId: null,
				watchRegion: "us",
				cachedRegion: null,
				priceSyncedAt: null,
			}),
		).toBe(false);
		expect(
			shouldRefreshGameSteamPrice({
				steamAppId: 570,
				watchRegion: null,
				cachedRegion: "us",
				priceSyncedAt: new Date(),
			}),
		).toBe(false);
	});

	test("refreshes when cache region differs from patron region", () => {
		expect(
			shouldRefreshGameSteamPrice({
				steamAppId: 570,
				watchRegion: "gb",
				cachedRegion: "us",
				priceSyncedAt: new Date(),
			}),
		).toBe(true);
	});

	test("refreshes when price_synced_at is older than one hour", () => {
		const stale = new Date(Date.now() - GAME_PRICE_SYNC_MAX_AGE_MS - 1);
		expect(
			shouldRefreshGameSteamPrice({
				steamAppId: 570,
				watchRegion: "us",
				cachedRegion: "us",
				priceSyncedAt: stale,
				now: new Date(),
			}),
		).toBe(true);
	});

	test("keeps fresh cache for the same region", () => {
		expect(
			shouldRefreshGameSteamPrice({
				steamAppId: 570,
				watchRegion: "US",
				cachedRegion: "us",
				priceSyncedAt: new Date(),
				now: new Date(),
			}),
		).toBe(false);
	});
});

describe("pricePayloadForWatchRegion", () => {
	test("without watch region, commerce fields are omitted", () => {
		expect(pricePayloadForWatchRegion(samplePrice, null)).toEqual({
			region: "us",
		});
	});

	test("wrong cached region omits commerce for the patron", () => {
		expect(pricePayloadForWatchRegion(samplePrice, "gb")).toEqual({
			region: "us",
		});
	});
});

describe("resolveGamePricePayloadAfterRefresh", () => {
	test("failed Steam refresh omits price and related commerce", () => {
		expect(
			resolveGamePricePayloadAfterRefresh(samplePrice, "us", null, true),
		).toEqual({ region: "us" });
	});
});

describe("parseGameCatalogueLimit", () => {
	test("defaults to 24 and caps at 60", () => {
		expect(parseGameCatalogueLimit(undefined)).toBe(24);
		expect(parseGameCatalogueLimit(999)).toBe(60);
		expect(parseGameCatalogueLimit(0)).toBe(1);
	});
});
