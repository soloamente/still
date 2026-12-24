import { describe, expect, test } from "bun:test";
import {
	applyPatronGameLog,
	applyPatronGameWishlist,
	createMemoryGamePatronLibraryStore,
	type PatronGameLogInput,
	resolveSteamPublishOnGameLog,
} from "../lib/game-patron-library";

const platforms = ["PC", "PlayStation 5"];

function baseLogInput(
	overrides: Partial<PatronGameLogInput> = {},
): PatronGameLogInput {
	return {
		userId: "user_a",
		gameId: 42,
		rating: 85,
		gameStatus: "playing",
		gameHours: 12.5,
		gamePlatform: "PC",
		watchedAt: new Date("2026-11-01T12:00:00.000Z"),
		visibility: "public",
		platforms,
		...overrides,
	};
}

describe("applyPatronGameLog", () => {
	test("logging a wishlisted game deletes wishlist and inserts one log", () => {
		const store = createMemoryGamePatronLibraryStore();
		store.seedWishlist("user_a", 42);

		const result = applyPatronGameLog(store, baseLogInput());

		expect(result.updated).toBe(false);
		expect(store.hasWishlist("user_a", 42)).toBe(false);
		expect(store.getLog("user_a", 42)).toMatchObject({
			gameId: 42,
			rating: 85,
			gameStatus: "playing",
		});
	});

	test("a second log for the same patron and game updates that log", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, baseLogInput({ rating: 70 }));

		const result = applyPatronGameLog(
			store,
			baseLogInput({ rating: 90, gameStatus: "finished" }),
		);

		expect(result.updated).toBe(true);
		expect(store.getLog("user_a", 42)?.rating).toBe(90);
		expect(store.getLog("user_a", 42)?.gameStatus).toBe("finished");
	});

	test("rejects unknown platform names", () => {
		const store = createMemoryGamePatronLibraryStore();
		expect(() =>
			applyPatronGameLog(store, baseLogInput({ gamePlatform: "Dreamcast" })),
		).toThrow(/platform/i);
	});

	test("clears wishlist after log even when pre-read missed the row", () => {
		const store = createMemoryGamePatronLibraryStore();
		store.seedWishlist("user_a", 42);
		store.hasWishlist = () => false;
		applyPatronGameLog(store, baseLogInput());
		expect(store.wishlists).toHaveLength(0);
	});

	test("omitted fields on update keep rating, status, and hours", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(
			store,
			baseLogInput({
				rating: 90,
				gameStatus: "finished",
				gameHours: 24,
			}),
		);
		applyPatronGameLog(store, {
			userId: "user_a",
			gameId: 42,
			visibility: "public",
			platforms,
		});
		expect(store.getLog("user_a", 42)).toMatchObject({
			rating: 90,
			gameStatus: "finished",
			gameHours: 24,
		});
	});

	test("null hours on update clear the stored hours", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, baseLogInput({ gameHours: 24 }));
		applyPatronGameLog(store, baseLogInput({ gameHours: null }));
		expect(store.getLog("user_a", 42)?.gameHours).toBeNull();
	});

	test("omitted platform on update keeps stored platform", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, baseLogInput({ gamePlatform: "PlayStation 5" }));
		expect(() =>
			applyPatronGameLog(store, {
				userId: "user_a",
				gameId: 42,
				visibility: "public",
				platforms,
			}),
		).not.toThrow();
		expect(store.getLog("user_a", 42)?.gamePlatform).toBe("PlayStation 5");
	});

	test("insert without platform still fails when game has no platforms", () => {
		const store = createMemoryGamePatronLibraryStore();
		expect(() =>
			applyPatronGameLog(store, {
				userId: "user_a",
				gameId: 42,
				visibility: "public",
				platforms: [],
			}),
		).toThrow(/platform/i);
	});

	test("insert with only gameId defaults playing and first platform", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, {
			userId: "user_a",
			gameId: 42,
			visibility: "public",
			platforms,
		});
		expect(store.getLog("user_a", 42)).toMatchObject({
			gameStatus: "playing",
			gamePlatform: "PC",
		});
	});

	test("update with only gameId keeps private visibility and watchedAt", () => {
		const store = createMemoryGamePatronLibraryStore();
		const savedAt = new Date("2025-06-15T12:00:00.000Z");
		applyPatronGameLog(
			store,
			baseLogInput({
				visibility: "private",
				watchedAt: savedAt,
				gameStatus: "playing",
			}),
		);
		applyPatronGameLog(store, {
			userId: "user_a",
			gameId: 42,
			platforms,
		});
		expect(store.getLog("user_a", 42)).toMatchObject({
			visibility: "private",
			watchedAt: savedAt,
		});
	});

	test("update with only gameId keeps finished status and stored platform", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(
			store,
			baseLogInput({
				gameStatus: "finished",
				gamePlatform: "PlayStation 5",
				gameHours: 40,
				rating: 95,
			}),
		);
		applyPatronGameLog(store, {
			userId: "user_a",
			gameId: 42,
			visibility: "public",
			platforms,
		});
		expect(store.getLog("user_a", 42)).toMatchObject({
			gameStatus: "finished",
			gamePlatform: "PlayStation 5",
			gameHours: 40,
			rating: 95,
		});
	});
});

describe("applyPatronGameWishlist", () => {
	test("wishlist for a logged game does not insert a row", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, baseLogInput());

		const result = applyPatronGameWishlist(store, {
			userId: "user_a",
			gameId: 42,
		});

		expect(result.inserted).toBe(false);
		expect(store.hasWishlist("user_a", 42)).toBe(false);
	});

	test("inserts when no log exists", () => {
		const store = createMemoryGamePatronLibraryStore();
		const result = applyPatronGameWishlist(store, {
			userId: "user_a",
			gameId: 42,
		});
		expect(result.inserted).toBe(true);
		expect(store.hasWishlist("user_a", 42)).toBe(true);
	});

	test("does not insert when a log exists at insert time", () => {
		const store = createMemoryGamePatronLibraryStore();
		applyPatronGameLog(store, baseLogInput());
		const result = applyPatronGameWishlist(store, {
			userId: "user_a",
			gameId: 42,
		});
		expect(result.inserted).toBe(false);
		expect(store.hasWishlist("user_a", 42)).toBe(false);
	});
});

describe("resolveSteamPublishOnGameLog", () => {
	test("mapper throw keeps the log and returns the missed-review note", async () => {
		const store = createMemoryGamePatronLibraryStore();
		const logResult = applyPatronGameLog(store, baseLogInput());
		const steam = await resolveSteamPublishOnGameLog({
			publishReviewOnLog: true,
			steamReachable: false,
			loadSteamReview: () => {
				throw new Error("steam down");
			},
			existingRecommendationIds: [],
			saveLog: () => {
				/* log already saved */
			},
		});

		expect(logResult.logId).toBeTruthy();
		expect(steam.note).toBe("Steam review was not brought over");
		expect(steam.insertReview).toBe(false);
	});
});
