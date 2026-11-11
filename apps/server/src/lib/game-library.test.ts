import { describe, expect, test } from "bun:test";
import {
	filterGameLogsByStatus,
	nextLibraryState,
	steamMinutesToHours,
} from "./game-library";

describe("steamMinutesToHours", () => {
	test("rounds to one decimal", () => {
		expect(steamMinutesToHours(90)).toBe(1.5);
		expect(steamMinutesToHours(100)).toBe(1.7);
	});
});

describe("nextLibraryState", () => {
	test("logging removes the wishlist row", () => {
		expect(
			nextLibraryState("log", { hasLog: false, hasWishlist: true }),
		).toEqual({
			hasLog: true,
			hasWishlist: false,
		});
	});

	test("a logged game cannot sit on the wishlist", () => {
		expect(
			nextLibraryState("wishlist", { hasLog: true, hasWishlist: false }),
		).toEqual({
			hasLog: true,
			hasWishlist: false,
		});
	});

	test("removing the log frees the game", () => {
		expect(
			nextLibraryState("remove-log", { hasLog: true, hasWishlist: false }),
		).toEqual({
			hasLog: false,
			hasWishlist: false,
		});
	});
});

describe("filterGameLogsByStatus", () => {
	const logs = [
		{ id: "a", status: "playing" as const },
		{ id: "b", status: "finished" as const },
		{ id: "c", status: "dropped" as const },
	];

	test("a status pill keeps that status", () => {
		expect(
			filterGameLogsByStatus(logs, "finished").map((log) => log.id),
		).toEqual(["b"]);
	});

	test("all keeps every status", () => {
		expect(filterGameLogsByStatus(logs, "all")).toHaveLength(3);
	});
});
