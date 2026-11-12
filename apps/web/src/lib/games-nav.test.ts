import { describe, expect, test } from "bun:test";
import { isGamesRoute } from "./games-nav";

describe("isGamesRoute", () => {
	test("the games catalogue and a game page are the games route", () => {
		expect(isGamesRoute("/games")).toBe(true);
		expect(isGamesRoute("/games/1942")).toBe(true);
	});

	test("home browse is not the games route", () => {
		expect(isGamesRoute("/home")).toBe(false);
		expect(isGamesRoute("/home?browse=community")).toBe(false);
	});
});
