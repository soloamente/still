import { describe, expect, test } from "bun:test";

import {
	type CloseUpPuzzle,
	closeUpPuzzles,
	puzzleProblems,
	stillSourceUrl,
} from "./puzzles";

const good: CloseUpPuzzle = {
	number: 1,
	medium: "movie",
	titleId: 1,
	title: "Example",
	year: 2000,
	platforms: [],
	stillKey: "k3v9q2m7x1",
	stillRef: "/abc.jpg",
	stillWidth: 3840,
	focus: { x: 0.5, y: 0.5 },
	widths: [0.15, 0.25, 0.4, 0.6, 0.8],
	descriptions: [
		"A red shape.",
		"A door.",
		"A room.",
		"Two people.",
		"A hall.",
	],
};

describe("puzzleProblems", () => {
	test("accepts a valid puzzle", () => {
		expect(puzzleProblems(good)).toEqual([]);
	});

	test("refuses a first view with too few real pixels", () => {
		expect(puzzleProblems({ ...good, stillWidth: 1920 })).toEqual([
			"first view is under 480 pixels",
		]);
	});

	test("refuses widths that do not grow", () => {
		expect(
			puzzleProblems({ ...good, widths: [0.2, 0.2, 0.4, 0.6, 0.8] }),
		).toEqual(["every view must be wider than the last"]);
	});

	test("refuses a description that names the title", () => {
		expect(
			puzzleProblems({
				...good,
				descriptions: ["The Example sign.", "b", "c", "d", "e"],
			}),
		).toEqual(["a description names the title"]);
	});
});

describe("closeUpPuzzles", () => {
	test("every real puzzle passes the checks", () => {
		for (const puzzle of closeUpPuzzles()) {
			expect({ n: puzzle.number, problems: puzzleProblems(puzzle) }).toEqual({
				n: puzzle.number,
				problems: [],
			});
		}
	});

	test("real puzzles have different still names", () => {
		const keys = closeUpPuzzles().map((p) => p.stillKey);
		expect(new Set(keys).size).toBe(keys.length);
	});
});

describe("stillSourceUrl", () => {
	test("points at the original image for each source", () => {
		expect(stillSourceUrl(good)).toBe(
			"https://image.tmdb.org/t/p/original/abc.jpg",
		);
		expect(stillSourceUrl({ ...good, medium: "game", stillRef: "sc123" })).toBe(
			"https://images.igdb.com/igdb/image/upload/t_original/sc123.jpg",
		);
	});
});
