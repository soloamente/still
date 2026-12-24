import { describe, expect, test } from "bun:test";
import {
	fallbackStoreOffers,
	ggDealsGameUrl,
	ggDealsRegion,
	itadListingUrl,
	mapGgDealsPrices,
	mapItadDeals,
	platformLogosFromIgdb,
	readItadVoucherCode,
	resolveGameStoreOffers,
} from "./game-store-offers";

const logos = platformLogosFromIgdb([
	{
		name: "PlayStation 5",
		platform_logo: { image_id: "plos" },
	},
	{
		name: "Xbox Series X|S",
		platform_logo: { image_id: "plfl" },
	},
]);

describe("platformLogosFromIgdb", () => {
	test("builds IGDB logo urls and skips a platform with no mark", () => {
		expect(logos).toEqual([
			{
				name: "PlayStation 5",
				logoUrl:
					"https://images.igdb.com/igdb/image/upload/t_logo_med/plos.png",
			},
			{
				name: "Xbox Series X|S",
				logoUrl:
					"https://images.igdb.com/igdb/image/upload/t_logo_med/plfl.png",
			},
		]);
		expect(
			platformLogosFromIgdb([{ name: "PC", platform_logo: null }]),
		).toEqual([]);
	});
});

describe("mapItadDeals", () => {
	test("keeps each shop price, voucher, and itad.link, cheapest first", () => {
		const listing =
			"https://itad.link/018d9386-b9c8-71ea-8724-47f829db21bd/?app=example";
		const offers = mapItadDeals([
			{
				shop: { id: 61, name: "Steam" },
				price: { amount: 31.99, currency: "EUR" },
				cut: 0,
				voucher: null,
				url: "https://store.steampowered.com/app/271590/",
			},
			{
				shop: { id: 6, name: "Fanatical" },
				price: { amount: 22.07, currency: "EUR" },
				cut: 31,
				voucher: { code: "PAWSOME20" },
				url: listing,
			},
			{
				shop: { id: 6, name: "Fanatical" },
				price: { amount: 30, currency: "EUR" },
				cut: 5,
				voucher: null,
				url: listing,
			},
		]);
		expect(offers.map((offer) => offer.storeName)).toEqual([
			"Fanatical",
			"Steam",
		]);
		expect(offers[0]).toMatchObject({
			id: "6",
			priceText: "€22.07",
			savingsPercent: 31,
			href: listing,
			couponCode: "PAWSOME20",
		});
		expect(offers[1]?.href).toBeNull();
		expect(offers[1]?.priceText).toBe("€31.99");
	});

	test("drops a deal with no price and ignores a blank voucher", () => {
		expect(readItadVoucherCode(null)).toBeNull();
		expect(readItadVoucherCode({ code: "  " })).toBeNull();
		expect(readItadVoucherCode("  ")).toBeNull();
		expect(itadListingUrl("https://itad.link/")).toBeNull();
		expect(
			mapItadDeals([
				{
					shop: { id: 61, name: "Steam" },
					price: { amount: 9.99, currency: "NOPE" },
					url: "https://itad.link/abc/",
				},
			]),
		).toEqual([]);
	});

	test("reads the bare string voucher prices v3 sends", () => {
		expect(readItadVoucherCode("ITAD15")).toBe("ITAD15");
		expect(readItadVoucherCode(" MUVE-BF-ITAD ")).toBe("MUVE-BF-ITAD");
		const [offer] = mapItadDeals([
			{
				shop: { id: 20, name: "GamersGate" },
				price: { amount: 41.64, currency: "USD" },
				cut: 41,
				voucher: "ITAD15",
				url: "https://itad.link/abc/",
			},
		]);
		expect(offer?.couponCode).toBe("ITAD15");
	});
});

describe("resolveGameStoreOffers", () => {
	test("keeps PlayStation and Xbox logos when there is no key-shop hit", () => {
		const offers = resolveGameStoreOffers({
			deals: [],
			storeNames: ["PlayStation Store", "Xbox Store", "PC"],
			platformLogos: logos,
			steamPriceText: null,
			steamDiscountPercent: null,
		});
		expect(offers.map((offer) => offer.storeName)).toEqual([
			"PlayStation Store",
			"Xbox Store",
		]);
		expect(offers[0]?.logoUrl).toContain("plos.png");
		expect(offers[0]?.priceText).toBeNull();
		expect(offers[0]?.href).toBeNull();
	});

	test("keeps the feed Steam price instead of rewriting it", () => {
		const href = "https://itad.link/018d9386-b9c8-71ea-8724-47f829db21bd/";
		const offers = resolveGameStoreOffers({
			deals: [
				{
					id: "61",
					storeName: "Steam",
					logoUrl: null,
					priceText: "$9.99",
					savingsPercent: 50,
					href,
					couponCode: null,
				},
			],
			storeNames: ["Steam", "PlayStation Store"],
			platformLogos: logos,
			steamPriceText: "€14.99",
			steamDiscountPercent: 25,
		});
		expect(offers[0]).toMatchObject({
			storeName: "Steam",
			priceText: "$9.99",
			savingsPercent: 50,
			href,
		});
		expect(offers[1]?.storeName).toBe("PlayStation Store");
	});

	test("adds the regional Steam price when the feed has no Steam row", () => {
		const offers = resolveGameStoreOffers({
			deals: [],
			storeNames: ["PlayStation Store"],
			platformLogos: logos,
			steamPriceText: "€14.99",
			steamDiscountPercent: 25,
		});
		expect(offers[0]).toMatchObject({
			storeName: "Steam",
			priceText: "€14.99",
			savingsPercent: 25,
			href: null,
		});
		expect(offers[1]?.storeName).toBe("PlayStation Store");
	});
});

describe("mapGgDealsPrices", () => {
	const page = "https://gg.deals/game/bodycam/?region=us";

	test("maps official and keyshop lows and keeps the gg.deals url", () => {
		expect(ggDealsRegion("UK")).toBe("gb");
		expect(ggDealsRegion("de")).toBe("de");
		expect(ggDealsRegion(null)).toBe("us");
		expect(ggDealsGameUrl("https://store.steampowered.com/app/1")).toBeNull();
		expect(
			mapGgDealsPrices({
				url: page,
				prices: {
					currentRetail: "33.32",
					currentKeyshops: "19.50",
					historicalRetail: "24.99",
					historicalKeyshops: "12.10",
					currency: "USD",
				},
			}),
		).toEqual([
			{
				id: "gg-retail",
				storeName: "Official stores",
				logoUrl: null,
				priceText: "$33.32",
				savingsPercent: null,
				href: page,
				couponCode: null,
				historicalPriceText: "$24.99",
				source: "ggdeals",
			},
			{
				id: "gg-keyshops",
				storeName: "Keyshops",
				logoUrl: null,
				priceText: "$19.50",
				savingsPercent: null,
				href: page,
				couponCode: null,
				historicalPriceText: "$12.10",
				source: "ggdeals",
			},
		]);
	});

	test("skips a missing current price and a non-gg.deals url", () => {
		expect(
			mapGgDealsPrices({
				url: "https://example.com/game",
				prices: {
					currentRetail: null,
					currentKeyshops: "9.00",
					historicalRetail: null,
					historicalKeyshops: null,
					currency: "EUR",
				},
			}),
		).toEqual([
			{
				id: "gg-keyshops",
				storeName: "Keyshops",
				logoUrl: null,
				priceText: "€9.00",
				savingsPercent: null,
				href: null,
				couponCode: null,
				historicalPriceText: null,
				source: "ggdeals",
			},
		]);
		expect(mapGgDealsPrices(null)).toEqual([]);
	});
});

describe("fallbackStoreOffers", () => {
	test("drops the PC label", () => {
		expect(
			fallbackStoreOffers({
				storeNames: ["PC"],
				platformLogos: [],
			}),
		).toEqual([]);
	});
});
