import { describe, expect, test } from "bun:test";

import { tmdbGenreNames } from "./tmdb-genre-names";

describe("tmdbGenreNames", () => {
	test("names film and series genres in order, up to the limit", () => {
		expect(tmdbGenreNames([18, 10765, 35], 2)).toEqual([
			"Drama",
			"Sci-Fi & Fantasy",
		]);
	});

	test("skips unknown ids and missing lists", () => {
		expect(tmdbGenreNames([1, 27], 2)).toEqual(["Horror"]);
		expect(tmdbGenreNames(null, 2)).toEqual([]);
	});
});
