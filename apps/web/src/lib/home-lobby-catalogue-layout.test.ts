import { describe, expect, test } from "bun:test";

import { movieHomeUsesSplitContainers } from "./home-lobby-catalogue-layout";

describe("movieHomeUsesSplitContainers", () => {
	test("films and series split the hero, continue watching, and catalogue", () => {
		expect(movieHomeUsesSplitContainers("movies", false)).toBe(true);
		expect(movieHomeUsesSplitContainers("tv", false)).toBe(true);
	});

	test("search and community keep a single lobby card", () => {
		expect(movieHomeUsesSplitContainers("movies", true)).toBe(false);
		expect(movieHomeUsesSplitContainers("tv", true)).toBe(false);
		expect(movieHomeUsesSplitContainers("community", false)).toBe(false);
	});
});
