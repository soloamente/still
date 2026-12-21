import { describe, expect, test } from "bun:test";

import { compareGuess, type TitleFacts } from "./clues";

const answer: TitleFacts = {
	id: 1,
	title: "Answer",
	year: 1999,
	genres: [
		{ id: "18", name: "Drama" },
		{ id: "80", name: "Crime" },
	],
	people: [{ id: "7", name: "Ana Example" }],
};

function guess(over: Partial<TitleFacts>): TitleFacts {
	return { ...answer, id: 2, title: "Guess", ...over };
}

describe("compareGuess", () => {
	test("says whether the answer is earlier, later or from the same year", () => {
		expect(compareGuess(guess({ year: 2005 }), answer).year).toBe("earlier");
		expect(compareGuess(guess({ year: 1990 }), answer).year).toBe("later");
		expect(compareGuess(guess({ year: 1999 }), answer).year).toBe("same");
	});

	test("names only what both titles share", () => {
		const clues = compareGuess(
			guess({
				genres: [
					{ id: "80", name: "Crime" },
					{ id: "35", name: "Comedy" },
				],
			}),
			answer,
		);
		expect(clues.genres).toEqual({ kind: "shared", names: ["Crime"] });
		expect(clues.people).toEqual({ kind: "shared", names: ["Ana Example"] });
	});

	test("two people with the same name are not a match", () => {
		const clues = compareGuess(
			guess({ people: [{ id: "8", name: "Ana Example" }] }),
			answer,
		);
		expect(clues.people).toEqual({ kind: "none" });
	});

	test("a missing fact is unknown, never 'no match'", () => {
		const clues = compareGuess(
			guess({ year: null, genres: [], people: null }),
			answer,
		);
		expect(clues).toEqual({
			year: "unknown",
			genres: { kind: "unknown" },
			people: { kind: "unknown" },
		});
	});
});
