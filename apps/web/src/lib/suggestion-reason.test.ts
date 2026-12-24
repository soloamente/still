import { describe, expect, test } from "bun:test";

import { filmReasonTitles, gameReasonTitles } from "./suggestion-reason";

describe("filmReasonTitles", () => {
	const becauseOf = [
		{ tmdbId: 7, title: "Dark", posterPath: "/d.jpg" },
		{ tmdbId: 8, title: "No poster", posterPath: null },
	];

	test("links films and shows to their own pages", () => {
		expect(filmReasonTitles({ becauseOf }, "tv")[0]?.href).toBe("/tv/7");
		expect(filmReasonTitles({ becauseOf }, "movie")[0]?.href).toBe("/movies/7");
	});

	test("leaves out titles without a poster", () => {
		expect(filmReasonTitles({ becauseOf }, "tv").map((t) => t.id)).toEqual([7]);
		expect(filmReasonTitles({}, "tv")).toEqual([]);
	});
});

describe("gameReasonTitles", () => {
	test("leaves out games without a cover", () => {
		const titles = gameReasonTitles({
			becauseOf: [
				{
					igdbId: 1,
					title: "Hades",
					coverUrl: "https://images.igdb.com/a.jpg",
				},
				{ igdbId: 2, title: "Nioh", coverUrl: null },
			],
		});
		expect(titles.map((t) => t.href)).toEqual(["/games/1"]);
	});
});
