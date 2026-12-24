import { describe, expect, test } from "bun:test";

import {
	coverCrop,
	initialPosterPhase,
	loadedPosterPhase,
	markPosterSeen,
	POSTER_DEVELOP_MIN_WAIT_MS,
	wasPosterSeen,
} from "./poster-develop";

const unloaded = {
	seen: false,
	complete: false,
	naturalWidth: 0,
	firstPaint: false,
};

describe("initialPosterPhase", () => {
	test("waits when the artwork still has to arrive", () => {
		expect(initialPosterPhase(unloaded)).toBe("waiting");
	});

	test("shows artwork that is loaded, half painted, seen, or in the first paint", () => {
		expect(initialPosterPhase({ ...unloaded, complete: true })).toBe("shown");
		expect(initialPosterPhase({ ...unloaded, naturalWidth: 342 })).toBe(
			"shown",
		);
		expect(initialPosterPhase({ ...unloaded, seen: true })).toBe("shown");
		expect(initialPosterPhase({ ...unloaded, firstPaint: true })).toBe("shown");
	});
});

describe("loadedPosterPhase", () => {
	test("develops only after a real wait", () => {
		expect(loadedPosterPhase("waiting", POSTER_DEVELOP_MIN_WAIT_MS)).toBe(
			"developing",
		);
		expect(loadedPosterPhase("waiting", 20)).toBe("shown");
	});

	test("never hides a poster that is already on screen", () => {
		expect(loadedPosterPhase("shown", 5000)).toBe("shown");
	});
});

describe("coverCrop", () => {
	test("trims the sides of wide artwork in a 2:3 frame", () => {
		expect(
			coverCrop({ width: 900, height: 600 }, { width: 200, height: 300 }),
		).toEqual({ x: 250, y: 0, width: 400, height: 600 });
	});

	test("uses the whole image while the frame has no size", () => {
		expect(
			coverCrop({ width: 342, height: 513 }, { width: 0, height: 0 }),
		).toEqual({ x: 0, y: 0, width: 342, height: 513 });
	});
});

test("remembers the posters seen in this visit", () => {
	expect(wasPosterSeen("a.jpg")).toBe(false);
	markPosterSeen("a.jpg");
	expect(wasPosterSeen("a.jpg")).toBe(true);
});
