import { describe, expect, test } from "bun:test";

import { presenceDotSurfaceClass } from "./patron-online-dot";

describe("presenceDotSurfaceClass", () => {
	test("active uses emerald", () => {
		expect(presenceDotSurfaceClass("active")).toContain("emerald");
	});

	test("every status has its own color", () => {
		const states = ["active", "away", "dnd", "offline"] as const;
		expect(new Set(states.map(presenceDotSurfaceClass)).size).toBe(4);
	});

	test("away uses a fixed orange", () => {
		expect(presenceDotSurfaceClass("away")).toContain("orange-400");
	});
});
