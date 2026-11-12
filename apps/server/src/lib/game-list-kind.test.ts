import { describe, expect, test } from "bun:test";
import { canAddToList } from "./game-list-kind";

describe("canAddToList", () => {
	test("a movies list accepts films and shows", () => {
		expect(canAddToList("movies", "movie")).toBe(true);
		expect(canAddToList("movies", "tv")).toBe(true);
		expect(canAddToList("movies", "game")).toBe(false);
	});

	test("a games list accepts only games", () => {
		expect(canAddToList("games", "game")).toBe(true);
		expect(canAddToList("games", "movie")).toBe(false);
		expect(canAddToList("games", "tv")).toBe(false);
	});
});
