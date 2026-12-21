import { describe, expect, test } from "bun:test";

import {
	type CloseUpEntry,
	clueLines,
	localDate,
	resultLine,
	shareText,
} from "./close-up";

const skip: CloseUpEntry = { kind: "skip" };
const wrong: CloseUpEntry = {
	kind: "guess",
	titleId: 2,
	title: "Wrong Film",
	correct: false,
	clues: {
		year: "earlier",
		genres: { kind: "shared", names: ["Drama", "Crime"] },
		people: { kind: "none" },
	},
};
const right: CloseUpEntry = {
	kind: "guess",
	titleId: 1,
	title: "Right Film",
	correct: true,
	clues: null,
};

describe("shareText", () => {
	test("a win shows the tries and never a title", () => {
		const text = shareText({
			number: 12,
			status: "won",
			entries: [wrong, skip, right],
			url: "https://example.test/close-up",
		});
		expect(text).toBe(
			"Sense Close-up 12 · 3/5\n○○●\nhttps://example.test/close-up",
		);
	});

	test("a loss reads X/5", () => {
		const text = shareText({
			number: 3,
			status: "lost",
			entries: [wrong, skip, skip, skip, skip],
			url: "https://example.test/close-up",
		});
		expect(text).toContain("X/5\n○○○○○");
	});
});

describe("clueLines", () => {
	test("explains the three clues in words", () => {
		if (wrong.kind !== "guess" || !wrong.clues) throw new Error("bad fixture");
		expect(clueLines(wrong.clues, "movie")).toEqual([
			{ label: "Year", text: "The answer is older" },
			{ label: "Genre", text: "Shares Drama and Crime" },
			{ label: "People", text: "No one in common" },
		]);
	});

	test("games talk about makers, and missing facts say so", () => {
		const lines = clueLines(
			{
				year: "unknown",
				genres: { kind: "unknown" },
				people: { kind: "none" },
			},
			"game",
		);
		expect(lines).toEqual([
			{ label: "Year", text: "Unknown" },
			{ label: "Genre", text: "Unknown" },
			{ label: "Made by", text: "Different makers" },
		]);
	});
});

test("resultLine states the result without teasing", () => {
	expect(resultLine("won", 1)).toBe("Got it on the first try");
	expect(resultLine("won", 3)).toBe("Got it in 3");
	expect(resultLine("lost", 5)).toBe("The answer was");
});

test("localDate uses the player's own calendar", () => {
	expect(localDate(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
});
