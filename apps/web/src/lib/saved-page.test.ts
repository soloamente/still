import { describe, expect, test } from "bun:test";
import {
	legacyQuotesRedirect,
	legacyWatchlistRedirect,
	parseSavedSection,
} from "./saved-page";

describe("parseSavedSection", () => {
	test("unknown values open the watchlist", () => {
		expect(parseSavedSection(null)).toBe("watchlist");
		expect(parseSavedSection("games")).toBe("watchlist");
	});

	test("wishlist and quotes are accepted", () => {
		expect(parseSavedSection("wishlist")).toBe("wishlist");
		expect(parseSavedSection("quotes")).toBe("quotes");
	});
});

describe("legacy redirects", () => {
	test("watchlist keeps its query on Saved", () => {
		const params = new URLSearchParams("order=title&providers=8");
		expect(legacyWatchlistRedirect(params)).toBe(
			"/saved?section=watchlist&order=title&providers=8",
		);
	});

	test("quotes keeps submitted status", () => {
		const params = new URLSearchParams("view=submitted&status=pending");
		expect(legacyQuotesRedirect(params)).toBe(
			"/saved?section=quotes&view=submitted&status=pending",
		);
	});
});
