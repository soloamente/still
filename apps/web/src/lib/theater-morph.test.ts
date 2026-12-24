import { describe, expect, test } from "bun:test";
import {
	isRectOnScreen,
	theaterMorphDuration,
	theaterMorphPose,
} from "./theater-morph";

const screen = { left: 100, top: 100, width: 1600, height: 900 };

describe("theaterMorphPose", () => {
	test("a 16:9 tile maps onto the 16:9 screen without cropping", () => {
		expect(
			theaterMorphPose(
				{ left: 0, top: 0, width: 320, height: 180 },
				screen,
				16,
			),
		).toEqual({
			translate: "-740px -460px",
			scale: "0.2",
			clipPath: "inset(0px 0px round 80px)",
		});
	});

	test("a square tile crops the sides evenly", () => {
		expect(
			theaterMorphPose({ left: 0, top: 0, width: 180, height: 180 }, screen, 0)
				.clipPath,
		).toBe("inset(0px 350px round 0px)");
	});
});

test("durations stay between 240 and 520 ms", () => {
	expect(theaterMorphDuration(screen, screen)).toBe(240);
	expect(
		theaterMorphDuration({ left: 0, top: 5000, width: 1, height: 1 }, screen),
	).toBe(520);
});

test("a tile scrolled out of view is off screen", () => {
	const viewport = { width: 1000, height: 800 };
	const tile = { left: 10, top: 10, width: 100, height: 50 };
	expect(isRectOnScreen(tile, viewport)).toBe(true);
	expect(isRectOnScreen({ ...tile, top: -60 }, viewport)).toBe(false);
	expect(isRectOnScreen({ ...tile, width: 0 }, viewport)).toBe(false);
});
