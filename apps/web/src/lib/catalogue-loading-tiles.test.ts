import { describe, expect, test } from "bun:test";

import { gridColumnCount, loadingTileCount } from "./catalogue-loading-tiles";

test("counts resolved grid columns", () => {
	expect(gridColumnCount("195px 195px 195.5px")).toBe(3);
	expect(gridColumnCount("none")).toBe(0);
	expect(gridColumnCount("")).toBe(0);
});

describe("loadingTileCount", () => {
	test("completes the last row and adds one more", () => {
		expect(loadingTileCount(20, 6)).toBe(10);
		expect(loadingTileCount(24, 6)).toBe(6);
		expect(loadingTileCount(0, 2)).toBe(2);
	});

	test("always ends on a full row", () => {
		for (const columns of [2, 3, 4, 5, 6]) {
			for (let items = 0; items < 40; items++) {
				expect((items + loadingTileCount(items, columns)) % columns).toBe(0);
			}
		}
	});

	test("shows none until the columns are known", () => {
		expect(loadingTileCount(20, 0)).toBe(0);
	});
});
