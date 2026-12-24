import { describe, expect, test } from "bun:test";

import {
	type CardMotion,
	dragCard,
	isBackUp,
	isCardSettled,
	RESTING_CARD,
	releaseCard,
	settleCard,
	stepCard,
	turnCard,
} from "./card-motion";

function run(motion: CardMotion, fps: number, seconds = 4): CardMotion {
	let next = motion;
	for (let i = 0; i < fps * seconds; i++) next = stepCard(next, 1 / fps);
	return next;
}

describe("card motion", () => {
	test("springs back to the front after a small drag", () => {
		const released = releaseCard(dragCard(RESTING_CARD, 0.6, 0.4), 0, 0);
		const end = run(released, 60);
		expect(isCardSettled(end)).toBe(true);
		expect(end.yaw).toBeCloseTo(0, 2);
	});

	test("a fling lands on a face, never edge-on", () => {
		const end = run(releaseCard(RESTING_CARD, 8, 0), 60);
		expect(isCardSettled(end)).toBe(true);
		expect(isBackUp(end)).toBe(true);
		expect(end.yaw).toBeCloseTo(Math.PI, 2);
	});

	test("turning twice shows the front again", () => {
		expect(isBackUp(turnCard(RESTING_CARD))).toBe(true);
		expect(isBackUp(turnCard(RESTING_CARD, 2))).toBe(false);
	});

	test("stays stable on slow and fast screens", () => {
		for (const fps of [15, 60, 240]) {
			expect(run(turnCard(RESTING_CARD), fps).yaw).toBeCloseTo(Math.PI, 2);
		}
	});

	test("never tips past its pitch limit while dragged", () => {
		expect(dragCard(RESTING_CARD, 0, 9).pitch).toBeLessThan(Math.PI / 2);
	});

	test("reduced motion goes straight to rest", () => {
		expect(isCardSettled(settleCard(turnCard(RESTING_CARD)))).toBe(true);
	});
});
