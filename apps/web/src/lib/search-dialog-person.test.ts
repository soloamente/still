import { describe, expect, test } from "bun:test";

import type { CastCrewSearchHit } from "./cast-crew-search-query";
import {
	personSpokenLabel,
	photosFirst,
	portraitSrcSet,
} from "./search-dialog-person";

function person(overrides: Partial<CastCrewSearchHit>): CastCrewSearchHit {
	return {
		id: 1,
		name: "Wes Anderson",
		profileUrl: null,
		knownForDepartment: null,
		knownForTitles: [],
		...overrides,
	};
}

describe("photosFirst", () => {
	test("keeps the ranking inside each group", () => {
		const people = [
			person({ id: 1 }),
			person({ id: 2, profileUrl: "a" }),
			person({ id: 3 }),
			person({ id: 4, profileUrl: "b" }),
		];
		expect(photosFirst(people).map(({ id }) => id)).toEqual([2, 4, 1, 3]);
	});
});

describe("personSpokenLabel", () => {
	test("says the role and the work, and skips what is missing", () => {
		expect(
			personSpokenLabel(
				person({
					knownForDepartment: "Directing",
					knownForTitles: ["Rushmore", "Isle of Dogs"],
					isFavorited: true,
				}),
			),
		).toBe(
			"Wes Anderson, Director, known for Rushmore, Isle of Dogs, favorited",
		);
		expect(personSpokenLabel(person({}))).toBe("Wes Anderson");
	});
});

describe("portraitSrcSet", () => {
	test("offers the larger TMDb file, and leaves other hosts alone", () => {
		expect(portraitSrcSet("https://image.tmdb.org/t/p/w185/a.jpg?cors")).toBe(
			"https://image.tmdb.org/t/p/w185/a.jpg?cors 185w, https://image.tmdb.org/t/p/h632/a.jpg?cors 421w",
		);
		expect(portraitSrcSet("https://example.com/a.jpg")).toBeUndefined();
	});
});
