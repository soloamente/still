import { describe, expect, test } from "bun:test";

import {
	ratingSwellAt,
	ratingSwellFrame,
	ratingSwellPath,
} from "./rating-swell";

const TRACK = { width: 500, height: 48 };

describe("rating swell", () => {
	test("starts at the thumb and has left the track by the end", () => {
		expect(ratingSwellFrame(0, TRACK).crest).toBe(476);
		const { crest, colorFrom } = ratingSwellFrame(1, TRACK);
		expect(colorFrom).toBe(0);
		expect(ratingSwellAt(0, crest, TRACK)).toBeLessThan(0.02);
	});

	test("colour only ever moves towards zero", () => {
		const edges = Array.from(
			{ length: 21 },
			(_, index) => ratingSwellFrame(index / 20, TRACK).colorFrom,
		);
		expect(edges).toEqual([...edges].sort((a, b) => b - a));
	});

	test("the outline stays inside its box, on wide and narrow tracks", () => {
		for (const track of [TRACK, { width: 160, height: 30 }]) {
			const pad = track.height * 0.25;
			for (let step = 0; step <= 20; step++) {
				const path = ratingSwellPath(
					ratingSwellFrame(step / 20, track),
					track,
					pad,
				);
				expect(path).not.toContain("NaN");
				for (const [, x, y] of path.matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)) {
					expect(Number(x)).toBeGreaterThanOrEqual(0);
					expect(Number(x)).toBeLessThanOrEqual(track.width);
					expect(Number(y)).toBeGreaterThanOrEqual(0);
					expect(Number(y)).toBeLessThanOrEqual(track.height + pad * 2);
				}
			}
		}
	});
});
