import { describe, expect, test } from "bun:test";

import { nearbySuggestionIds, suggestionItemFromFilm } from "./suggestion-item";

describe("nearbySuggestionIds", () => {
	test("returns the active card with its neighbours", () => {
		expect(nearbySuggestionIds([1, 2, 3, 4, 5], 3, 1)).toEqual([2, 3, 4]);
	});

	test("stops at the ends of the row", () => {
		expect(nearbySuggestionIds([1, 2, 3], 1, 2)).toEqual([1, 2, 3]);
	});

	test("returns nothing when the active card is not in the row", () => {
		expect(nearbySuggestionIds([1, 2], 9, 2)).toEqual([]);
		expect(nearbySuggestionIds([1, 2], null, 2)).toEqual([]);
	});
});

describe("suggestionItemFromFilm", () => {
	const film = { tmdbId: 7, title: "Seven", posterPath: "/p.jpg", year: 1995 };

	test("links shows and films to their own pages", () => {
		expect(suggestionItemFromFilm(film, "movie").href).toBe("/movies/7");
		expect(suggestionItemFromFilm(film, "tv").href).toBe("/tv/7");
	});

	test("falls back to the poster and keeps two genres", () => {
		const item = suggestionItemFromFilm(
			{ ...film, genres: ["Crime", "Mystery", "Thriller"] },
			"movie",
		);
		expect(item.art?.small).toContain("/w780/p.jpg");
		expect(item.art?.large).toBeNull();
		expect(item.facts).toEqual(["1995", "Crime", "Mystery"]);
	});
});
