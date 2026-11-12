import { describe, expect, test } from "bun:test";
import { gameCommunityScore } from "./game-community-score";

describe("gameCommunityScore", () => {
	test("private logs are excluded and one public score counts", () => {
		expect(
			gameCommunityScore([
				{ visibility: "public", rating: 80 },
				{ visibility: "private", rating: 10 },
				{ visibility: "public", rating: null },
			]),
		).toEqual({ averageRating: 8, ratingsCount: 1 });
	});

	test("no public ratings is an empty score", () => {
		expect(gameCommunityScore([])).toEqual({
			averageRating: null,
			ratingsCount: 0,
		});
	});
});
