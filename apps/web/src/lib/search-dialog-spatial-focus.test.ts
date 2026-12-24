import { describe, expect, test } from "bun:test";

import {
	moveSpatialFocus,
	type SpatialItem,
} from "./search-dialog-spatial-focus";

function box(
	index: number,
	left: number,
	top: number,
	width = 100,
	height = 100,
): SpatialItem {
	return { index, left, top, right: left + width, bottom: top + height };
}

/** A lead tile two wide and two tall, then tiles filling in around it. */
const wall = [
	box(0, 0, 0, 210, 210),
	box(1, 220, 0),
	box(2, 330, 0),
	box(3, 220, 110),
	box(4, 330, 110),
	box(5, 0, 220),
	box(6, 110, 220),
	box(7, 220, 220),
];

describe("moveSpatialFocus", () => {
	test("starts at the first stop, or the last when going up", () => {
		expect(moveSpatialFocus(null, wall, "down")).toBe(0);
		expect(moveSpatialFocus(null, wall, "up")).toBe(7);
	});

	test("goes around the lead tile", () => {
		expect(moveSpatialFocus(0, wall, "right")).toBe(1);
		expect(moveSpatialFocus(3, wall, "left")).toBe(0);
		expect(moveSpatialFocus(0, wall, "down")).toBe(5);
		expect(moveSpatialFocus(6, wall, "up")).toBe(0);
	});

	test("keeps the column going down, and finds the closest on a short row", () => {
		expect(moveSpatialFocus(1, wall, "down")).toBe(3);
		expect(moveSpatialFocus(4, wall, "down")).toBe(7);
	});

	test("stays at the edges", () => {
		expect(moveSpatialFocus(2, wall, "right")).toBe(2);
		expect(moveSpatialFocus(0, wall, "up")).toBe(0);
		expect(moveSpatialFocus(7, wall, "down")).toBe(7);
		expect(moveSpatialFocus(null, [], "down")).toBe(0);
	});
});
