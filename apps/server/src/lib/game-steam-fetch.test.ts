import { afterEach, describe, expect, test } from "bun:test";

import {
	fetchPatronSteamReviewForApp,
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
		).toBe("unusable");
	});

	test("HTML and unclear JSON are unusable (Steam-down path)", () => {
		expect(
			parsePatronSteamRecommendedHttpBody(
				"<html><title>Steam Community :: Patron</title></html>",
				"9",
			).kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody("not json at all", "9").kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody("{not-valid-json", "9").kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({ success: 1, title: "mystery" }),
				"9",
			).kind,
		).toBe("unusable");
	});

	test("only an explicit empty reviews array means no review", () => {
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({ success: 1, reviews: [] }),
				"9",
			).kind,
		).toBe("none");
		expect(
			parsePatronSteamRecommendedHttpBody(JSON.stringify({ success: 0 }), "9")
				.kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({ success: false }),
				"9",
			).kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody(JSON.stringify({}), "9").kind,
		).toBe("unusable");
		expect(
			parsePatronSteamRecommendedHttpBody(JSON.stringify([]), "9").kind,
		).toBe("unusable");
	});
});

describe("fetchPatronSteamReviewForApp", () => {
	test("throws when Steam returns HTML instead of JSON", async () => {
		globalThis.fetch = () =>
			Promise.resolve(new Response("<html></html>", { status: 200 }));
		await expect(fetchPatronSteamReviewForApp("9", 570)).rejects.toThrow(
			"unusable",
		);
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
