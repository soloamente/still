import { afterEach, describe, expect, test } from "bun:test";

import {
	fetchSteamAppDetails,
	parsePatronSteamRecommendedHttpBody,
} from "./game-steam-fetch";

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

describe("parsePatronSteamRecommendedHttpBody", () => {
	test("accepts JSON review payloads only for the patron steam id", () => {
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({
					recommendationid: "42",
					review: "Great",
					author: { steamid: "9" },
				}),
				"9",
			),
		).toEqual({
			kind: "found",
			mapped: { recommendationId: "42", body: "Great" },
		});
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({
					recommendationid: "42",
					review: "Great",
					author: { steamid: "8" },
				}),
				"9",
			).kind,
		).toBe("none");
	});

	test("treats HTML without review text as no review", () => {
		expect(
			parsePatronSteamRecommendedHttpBody(
				"<html><title>Steam Community :: Patron</title></html>",
				"9",
			).kind,
		).toBe("none");
	});
});

describe("fetchSteamAppDetails", () => {
	test("network throw still omits Steam data (returns null)", async () => {
		globalThis.fetch = () => {
			throw new Error("ECONNRESET");
		};
		expect(await fetchSteamAppDetails(570, "us")).toBeNull();
	});
});
