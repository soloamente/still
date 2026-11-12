import { describe, expect, test } from "bun:test";
import {
	reviewSyncAfterLocalEdit,
	reviewSyncAfterSteamDeletion,
	reviewSyncAfterSteamEdit,
	steamPublishOutcome,
} from "./game-review-sync";

const note = "Steam review was not brought over";

describe("steamPublishOutcome", () => {
	test("the preference off saves the log and skips the review", () => {
		expect(
			steamPublishOutcome({
				preferenceOn: false,
				steamReachable: true,
				steamRecommendationId: "9",
				existingIds: [],
			}),
		).toEqual({
			saveLog: true,
			insertReview: false,
			note: null,
			steamSync: false,
		});
	});

	test("no Steam review still saves the log", () => {
		expect(
			steamPublishOutcome({
				preferenceOn: true,
				steamReachable: true,
				steamRecommendationId: null,
				existingIds: [],
			}).insertReview,
		).toBe(false);
	});

	test("Steam down saves the log and sets the note", () => {
		expect(
			steamPublishOutcome({
				preferenceOn: true,
				steamReachable: false,
				steamRecommendationId: "9",
				existingIds: [],
			}),
		).toMatchObject({ saveLog: true, insertReview: false, note });
	});

	test("the same Steam review is not copied twice", () => {
		expect(
			steamPublishOutcome({
				preferenceOn: true,
				steamReachable: true,
				steamRecommendationId: "9",
				existingIds: ["9"],
			}).insertReview,
		).toBe(false);
	});

	test("a new Steam review is inserted with sync on", () => {
		expect(
			steamPublishOutcome({
				preferenceOn: true,
				steamReachable: true,
				steamRecommendationId: "9",
				existingIds: [],
			}),
		).toMatchObject({ insertReview: true, steamSync: true, note: null });
	});
});

describe("review sync flags", () => {
	test("editing on Sense turns sync off", () => {
		expect(reviewSyncAfterLocalEdit()).toEqual({ steamSync: false });
	});

	test("a synced review takes the new Steam text", () => {
		expect(reviewSyncAfterSteamEdit({ steamSync: true })).toEqual({
			replaceBodyFromSteam: true,
		});
	});

	test("sync off leaves the Sense text", () => {
		expect(reviewSyncAfterSteamEdit({ steamSync: false })).toEqual({
			replaceBodyFromSteam: false,
		});
	});

	test("a deleted Steam review keeps the Sense copy and stops sync", () => {
		expect(reviewSyncAfterSteamDeletion()).toEqual({
			steamSync: false,
			keepSenseCopy: true,
		});
	});
});
