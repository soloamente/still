import { describe, expect, test } from "bun:test";

import { groupWordsIntoLines } from "./surface-type";

const word = (text: string, top: number) => ({ text, top });

describe("groupWordsIntoLines", () => {
	test("joins words that sit on the same line", () => {
		const lines = groupWordsIntoLines(
			[word("Mara", 10), word("Ellison", 10)],
			2,
		);
		expect(lines.map((line) => line.text)).toEqual(["Mara Ellison"]);
	});

	test("starts a new line where the words wrap", () => {
		const lines = groupWordsIntoLines(
			[word("Mara", 10), word("Ellison", 30)],
			2,
		);
		expect(lines.map((line) => line.text)).toEqual(["Mara", "Ellison"]);
	});

	test("cuts what doesn't fit with an ellipsis", () => {
		const lines = groupWordsIntoLines(
			[word("One", 0), word("two", 20), word("three", 40)],
			2,
		);
		expect(lines.map((line) => line.text)).toEqual(["One", "two…"]);
	});
});
