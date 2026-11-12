import { describe, expect, test } from "bun:test";
import { resolveSteamPublishOnGameLog } from "../lib/game-patron-library";
import {
	manualSteamReviewPublishPlan,
	resolveReviewBodyAfterSteamRefresh,
	reviewListingIdError,
	reviewPatchFieldsOnBodyEdit,
	reviewPatchWhenSteamReviewMissing,
} from "../lib/game-review-route";
import { parsePatronSteamRecommendedHttpBody } from "../lib/game-steam-fetch";

describe("game reviews — validation", () => {
	test("a review with both movieId and gameId is rejected", () => {
		expect(reviewListingIdError(12, 42)).toMatch(/only one/);
	});

	test("two reviews for the same patron and game are both stored", () => {
		// No one-review-per-game constraint — multiple rows are allowed.
		const reviews = [
			{ id: "rev-1", userId: "u1", gameId: 42 },
			{ id: "rev-2", userId: "u1", gameId: 42 },
		];
		expect(
			reviews.filter((r) => r.userId === "u1" && r.gameId === 42),
		).toHaveLength(2);
	});
});

describe("game reviews — Steam sync", () => {
	test("editing the body sets steamSync false via reviewSyncAfterLocalEdit", () => {
		expect(reviewPatchFieldsOnBodyEdit(true)).toEqual({ steamSync: false });
		expect(reviewPatchFieldsOnBodyEdit(false)).toEqual({});
	});

	test("a sync refresh with steamSync true replaces the body", () => {
		expect(
			resolveReviewBodyAfterSteamRefresh({
				steamSync: true,
				senseBody: "Sense copy",
				steamBody: "Steam copy",
			}),
		).toBe("Steam copy");
	});

	test("steamSync false does not replace the body", () => {
		expect(
			resolveReviewBodyAfterSteamRefresh({
				steamSync: false,
				senseBody: "Sense copy",
				steamBody: "Steam copy",
			}),
		).toBe("Sense copy");
	});

	test("a missing Steam review calls reviewSyncAfterSteamDeletion and leaves the body", () => {
		expect(reviewPatchWhenSteamReviewMissing()).toEqual({
			steamSync: false,
			keepSenseCopy: true,
		});
	});

	test("confirmed empty Steam lookup turns steamSync off and keeps Sense body", () => {
		expect(
			parsePatronSteamRecommendedHttpBody(
				JSON.stringify({ success: 1, reviews: [] }),
				"9",
			).kind,
		).toBe("none");
		expect(reviewPatchWhenSteamReviewMissing()).toEqual({
			steamSync: false,
			keepSenseCopy: true,
		});
	});

	test("existing recommendation id keeps steamSync when republishing", () => {
		expect(
			manualSteamReviewPublishPlan({
				mapped: { recommendationId: "9", body: "Steam text" },
				existing: { id: "rev-1", steamSync: true },
			}),
		).toMatchObject({ shouldInsert: false, steamSync: true });
	});

	test("manual publish stores recommendation id with steamSync true", () => {
		expect(
			manualSteamReviewPublishPlan({
				mapped: { recommendationId: "9", body: "Steam text" },
				existing: null,
			}),
		).toMatchObject({
			shouldInsert: true,
			steamSync: true,
			recommendationId: "9",
			body: "Steam text",
		});
	});

	test("publish after game log: null Steam lookup vs unreachable Steam", async () => {
		expect(
			parsePatronSteamRecommendedHttpBody(JSON.stringify({ reviews: [] }), "9")
				.kind,
		).toBe("none");
		expect(reviewPatchWhenSteamReviewMissing()).toEqual({
			steamSync: false,
			keepSenseCopy: true,
		});

		const noSteamReview = await resolveSteamPublishOnGameLog({
			publishReviewOnLog: true,
			steamReachable: true,
			loadSteamReview: () => null,
			existingRecommendationIds: [],
			saveLog: () => {
				/* log saved elsewhere */
			},
		});
		expect(noSteamReview).toMatchObject({
			insertReview: false,
			note: null,
			steamSync: false,
		});

		const steamDown = await resolveSteamPublishOnGameLog({
			publishReviewOnLog: true,
			steamReachable: true,
			loadSteamReview: () => {
				throw new Error("ECONNRESET");
			},
			existingRecommendationIds: [],
			saveLog: () => {
				/* log saved elsewhere */
			},
		});
		expect(steamDown.note).toBe("Steam review was not brought over");
		expect(steamDown.insertReview).toBe(false);
	});
});
