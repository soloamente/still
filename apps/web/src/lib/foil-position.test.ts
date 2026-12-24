import { describe, expect, test } from "bun:test";

import {
	easeRestTilt,
	foilPositionFromPointer,
	foilPositionFromTilt,
} from "./foil-position";

const rect = { left: 100, top: 50, width: 200, height: 300 };

describe("foilPositionFromPointer", () => {
	test("maps the pointer to a percentage of the poster", () => {
		expect(foilPositionFromPointer({ x: 150, y: 200 }, rect)).toEqual({
			x: 25,
			y: 50,
		});
	});

	test("stays on the poster when the pointer is outside it", () => {
		expect(foilPositionFromPointer({ x: 0, y: 900 }, rect)).toEqual({
			x: 0,
			y: 100,
		});
	});

	test("gives nothing for a poster with no size", () => {
		expect(
			foilPositionFromPointer({ x: 0, y: 0 }, { ...rect, width: 0 }),
		).toBeNull();
	});
});

describe("tilt", () => {
	const held = { beta: 50, gamma: 0 };

	test("is centred for however the phone is held", () => {
		expect(foilPositionFromTilt(held, easeRestTilt(null, held))).toEqual({
			x: 50,
			y: 50,
		});
	});

	test("moves the light with the phone and stops at the edges", () => {
		expect(foilPositionFromTilt({ beta: 50, gamma: 10 }, held).x).toBe(68);
		expect(foilPositionFromTilt({ beta: 50, gamma: -80 }, held).x).toBe(0);
	});

	test("the resting angle drifts towards a new grip", () => {
		const rest = easeRestTilt(held, { beta: 60, gamma: 0 });
		expect(rest.beta).toBeGreaterThan(50);
		expect(rest.beta).toBeLessThan(51);
	});
});
