import { expect, test } from "bun:test";

import { familiarFaceLine } from "./familiar-face-line";

const face = (titles: string[], count = titles.length) => ({
	id: 1,
	name: "Amy Adams",
	role: "Louise",
	profilePath: null,
	count,
	seen: titles.map((title, tmdbId) => ({
		kind: "movie" as const,
		tmdbId,
		title,
		posterPath: null,
	})),
});

test("names up to two titles and counts the rest", () => {
	expect(familiarFaceLine(face(["Arrival"]))).toBe(
		"From Arrival in your diary",
	);
	expect(familiarFaceLine(face(["Arrival", "Her"]))).toBe(
		"From Arrival and Her in your diary",
	);
	expect(familiarFaceLine(face(["Arrival", "Her", "Doubt"], 5))).toBe(
		"From Arrival, Her and 3 more in your diary",
	);
	expect(familiarFaceLine(face([], 1))).toBe("In 1 title from your diary");
});
