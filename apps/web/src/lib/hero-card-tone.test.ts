import { describe, expect, test } from "bun:test";

import { heroCardTone } from "./hero-card-tone";

describe("heroCardTone", () => {
	test("leaves a dark colour as it is", () => {
		expect(heroCardTone("rgb(40, 24, 24)")).toBe("rgb(40, 24, 24)");
	});

	test("darkens a bright colour and keeps its hue", () => {
		expect(heroCardTone("rgb(200, 100, 100)")).toBe("rgb(73, 36, 36)");
	});

	test("ignores anything that is not a sampled colour", () => {
		expect(heroCardTone(null)).toBeNull();
		expect(heroCardTone("var(--card)")).toBeNull();
	});
});
