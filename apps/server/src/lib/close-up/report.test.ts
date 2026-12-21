import { expect, test } from "bun:test";

import { summariseDay } from "./report";
import type { Round, RoundEntry } from "./round";

const skip: RoundEntry = { kind: "skip" };
const right: RoundEntry = {
	kind: "guess",
	titleId: 1,
	title: "A",
	correct: true,
	clues: null,
};
const round = (...entries: RoundEntry[]): Round => ({ entries });

test("counts testers apart from everyone else", () => {
	const rows = [
		{ player: "t-one00000", round: round(skip, right) },
		{ player: "t-two00000", round: round(skip) },
		{ player: "g-other0000", round: round(right) },
	];
	expect(summariseDay(rows)).toEqual({
		testers: { played: 2, finished: 1, won: 1, averageTries: 2 },
		others: { played: 1, finished: 1, won: 1, averageTries: 1 },
	});
});

test("an empty day has no average", () => {
	expect(summariseDay([]).testers).toEqual({
		played: 0,
		finished: 0,
		won: 0,
		averageTries: null,
	});
});
