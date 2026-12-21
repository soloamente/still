import { describe, expect, test } from "bun:test";

import {
	addEntry,
	EMPTY_ROUND,
	hasGuessed,
	isDateSomewhere,
	type Round,
	type RoundEntry,
	roundStatus,
	viewRect,
} from "./round";

const skip: RoundEntry = { kind: "skip" };
const right: RoundEntry = {
	kind: "guess",
	titleId: 1,
	title: "Answer",
	correct: true,
	clues: null,
};

function play(...entries: RoundEntry[]): Round {
	return entries.reduce(addEntry, EMPTY_ROUND);
}

describe("round", () => {
	test("is lost after five tries and won on a right guess", () => {
		expect(roundStatus(play(skip, skip, skip, skip))).toBe("playing");
		expect(roundStatus(play(skip, skip, skip, skip, skip))).toBe("lost");
		expect(roundStatus(play(skip, skip, skip, skip, right))).toBe("won");
	});

	test("ignores anything after the round is over", () => {
		const won = play(right);
		expect(addEntry(won, skip)).toBe(won);
	});

	test("knows which titles were already guessed", () => {
		expect(hasGuessed(play(right), 1)).toBe(true);
		expect(hasGuessed(play(skip), 1)).toBe(false);
	});
});

describe("viewRect", () => {
	test("centres on the focus point", () => {
		const rect = viewRect({ x: 0.5, y: 0.5 }, 0.2);
		expect(rect.x).toBeCloseTo(0.4);
		expect(rect.y).toBeCloseTo(0.4);
		expect(rect.size).toBe(0.2);
	});

	test("shifts to stay inside the picture", () => {
		expect(viewRect({ x: 0, y: 1 }, 0.2)).toEqual({ x: 0, y: 0.8, size: 0.2 });
	});
});

describe("isDateSomewhere", () => {
	const noon = Date.parse("2027-01-11T12:30:00Z");

	test("accepts today and tomorrow when the far east is already there", () => {
		expect(isDateSomewhere("2027-01-11", noon)).toBe(true);
		expect(isDateSomewhere("2027-01-12", noon)).toBe(true);
	});

	test("refuses dates that are over or not begun anywhere", () => {
		expect(isDateSomewhere("2027-01-10", noon)).toBe(false);
		expect(isDateSomewhere("2027-01-13", noon)).toBe(false);
	});

	test("keeps yesterday open until the far west finishes it", () => {
		const morning = Date.parse("2027-01-11T11:30:00Z");
		expect(isDateSomewhere("2027-01-10", morning)).toBe(true);
	});
});
