import { describe, expect, test } from "bun:test";

import {
	PROFILE_GAMES_DEFAULT_LIMIT,
	PROFILE_GAMES_MAX_LIMIT,
	parseProfileGamesLimit,
	parseProfileGamesOrder,
	parseProfileGamesPage,
	parseProfileGamesStatus,
	profileGamesTotalPages,
} from "./profile-games-query";

describe("profile games query args", () => {
	test("order defaults to latest and keeps known values", () => {
		expect(parseProfileGamesOrder(undefined)).toBe("latest");
		expect(parseProfileGamesOrder("earliest")).toBe("earliest");
		expect(parseProfileGamesOrder("title")).toBe("title");
		expect(parseProfileGamesOrder("bogus")).toBe("latest");
	});

	test("status falls back to all", () => {
		expect(parseProfileGamesStatus("playing")).toBe("playing");
		expect(parseProfileGamesStatus("finished")).toBe("finished");
		expect(parseProfileGamesStatus("dropped")).toBe("dropped");
		expect(parseProfileGamesStatus("wishlist")).toBe("all");
		expect(parseProfileGamesStatus(undefined)).toBe("all");
	});

	test("page and limit are clamped", () => {
		expect(parseProfileGamesPage("0")).toBe(1);
		expect(parseProfileGamesPage("3")).toBe(3);
		expect(parseProfileGamesLimit(undefined)).toBe(PROFILE_GAMES_DEFAULT_LIMIT);
		expect(parseProfileGamesLimit("999")).toBe(PROFILE_GAMES_MAX_LIMIT);
	});

	test("total pages is zero when there are no logs", () => {
		expect(profileGamesTotalPages(0, 36)).toBe(0);
		expect(profileGamesTotalPages(37, 36)).toBe(2);
	});
});
