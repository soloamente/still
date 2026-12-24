import { describe, expect, test } from "bun:test";
import { isGamesRoute, isMoviesDetailRoute } from "./games-nav";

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

describe("isMoviesDetailRoute", () => {
	test("film and series detail pages count as Movies", () => {
		expect(isMoviesDetailRoute("/movies/693134")).toBe(true);
		expect(isMoviesDetailRoute("/tv/1399?view=community")).toBe(true);
		expect(isMoviesDetailRoute("/movies/550/credits")).toBe(true);
	});

	test("other routes do not", () => {
		expect(isMoviesDetailRoute("/home")).toBe(false);
		expect(isMoviesDetailRoute("/games/26192")).toBe(false);
		expect(isMoviesDetailRoute("/moviesx/1")).toBe(false);
		expect(isMoviesDetailRoute("/people/287")).toBe(false);
	});
});
