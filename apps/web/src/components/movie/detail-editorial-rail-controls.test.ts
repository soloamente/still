import { describe, expect, test } from "bun:test";

import { holdDotsWindowStart } from "./detail-editorial-rail-controls";

describe("holdDotsWindowStart", () => {
	test("shows everything when the rail is short", () => {
		expect(holdDotsWindowStart(3, 5, 5)).toBe(0);
	});

	test("keeps the active pill centered mid-rail", () => {
		expect(holdDotsWindowStart(50, 100, 9)).toBe(46);
	});

	test("clamps at both ends", () => {
		expect(holdDotsWindowStart(1, 100, 9)).toBe(0);
		expect(holdDotsWindowStart(99, 100, 9)).toBe(91);
	});
});
