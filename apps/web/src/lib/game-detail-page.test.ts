import { describe, expect, test } from "bun:test";
import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";
import {
	bestGameOffer,
	gamePriceTeaser,
	soleCheapestOfferId,
} from "./game-best-offer";
import { parseGameDetailTab } from "./game-detail-sections";
import {
	buildGameJsonLd,
	gameMetaDescription,
	serializeJsonLd,
} from "./game-page-seo";
import { gamePlatformFamilies } from "./game-platform-families";
import { timeToBeatRows } from "./game-time-to-beat";

describe("gamePlatformFamilies", () => {
	test("groups consoles by maker, newest release first", () => {
		const families = gamePlatformFamilies(
			[
				"PlayStation 4",
				"PC (Microsoft Windows)",
				"PlayStation 5",
				"Wii U",
				"Google Stadia",
			],
			[
				{ platform: "PlayStation 4", date: "2015-05-19" },
				{ platform: "PlayStation 5", date: "2022-12-14" },
			],
		);
		expect(families.map((family) => family.label)).toEqual([
			"PlayStation",
			"Nintendo",
			"Computer",
			"Other",
		]);
		expect(families[0]?.versions).toEqual([
			{ name: "PlayStation 5", date: "2022-12-14" },
			{ name: "PlayStation 4", date: "2015-05-19" },
		]);
		expect(families[2]?.versions).toEqual([{ name: "Windows", date: null }]);
	});
});

describe("bestGameOffer", () => {
	const offer = (
		storeName: string,
		priceText: string | null,
		source?: "itad" | "ggdeals",
	) => ({
		id: storeName,
		storeName,
		priceText,
		savingsPercent: null,
		href: null,
		source,
	});

	test("picks the cheapest named store and ignores GG.deals totals", () => {
		const offers = [
			offer("Steam", "$1,039.99"),
			offer("GOG", "$9.99", "itad"),
			offer("Keyshops", "$2.00", "ggdeals"),
			offer("Xbox", null),
		];
		expect(bestGameOffer(offers)?.storeName).toBe("GOG");
		expect(gamePriceTeaser(offers)).toBe("From $9.99 at GOG");
	});

	test("only a strictly cheaper store is the best price", () => {
		const steam = offer("Steam", "$19.99");
		expect(soleCheapestOfferId([steam])).toBeNull();
		expect(soleCheapestOfferId([steam, offer("GOG", "$19.99")])).toBeNull();
		expect(soleCheapestOfferId([steam, offer("GOG", "$9.99")])).toBe("GOG");
	});

	test("mixed currencies have no best price", () => {
		expect(
			bestGameOffer([offer("Steam", "€20.00"), offer("GOG", "$9.99")]),
		).toBeNull();
	});

	test("zero reads as free", () => {
		expect(gamePriceTeaser([offer("Steam", "$0.00")])).toBe("Free at Steam");
	});
});

describe("timeToBeatRows", () => {
	test("scales to the longest row and adds the viewer's hours", () => {
		expect(
			timeToBeatRows({ mainStory: 50, completionist: 100 }, "200.0").map(
				(row) => [row.id, row.percent],
			),
		).toEqual([
			["main", 25],
			["complete", 50],
			["viewer", 100],
		]);
	});

	test("viewer hours alone have nothing to compare with", () => {
		expect(timeToBeatRows(undefined, "12")).toEqual([]);
	});
});

test("parseGameDetailTab falls back to Info", () => {
	expect(parseGameDetailTab("buy", false)).toBe("buy");
	expect(parseGameDetailTab("achievements", false)).toBe("about");
	expect(parseGameDetailTab("achievements", true)).toBe("achievements");
	expect(parseGameDetailTab(["buy", "x"], true)).toBe("about");
});

describe("page metadata", () => {
	const game = {
		igdbId: 7,
		title: "Demo",
		coverUrl: null,
		about: { summary: `${"word ".repeat(60)}</script>`, developer: "Studio" },
		community: { averageRating: 8.5, ratingsCount: 2 },
	} as unknown as GameDetailPayload;

	test("cuts the summary at a word", () => {
		const text = gameMetaDescription(game);
		expect(text.length).toBeLessThanOrEqual(160);
		expect(text.endsWith("word…")).toBe(true);
	});

	test("structured data can't close its script tag", () => {
		const json = serializeJsonLd(buildGameJsonLd(game, "https://x.test"));
		expect(json).not.toContain("</script>");
		expect(JSON.parse(json).aggregateRating.ratingValue).toBe(8.5);
	});
});
