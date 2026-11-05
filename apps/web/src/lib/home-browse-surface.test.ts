import { describe, expect, test } from "bun:test";

import { homeStickyBrowseActive } from "./home-browse-surface";

describe("homeStickyBrowseActive", () => {
	test("films and series both highlight Movies", () => {
		expect(homeStickyBrowseActive("movies")).toBe("movies");
		expect(homeStickyBrowseActive("tv")).toBe("movies");
	});

	test("community stays Community", () => {
		expect(homeStickyBrowseActive("community")).toBe("community");
	});
});
