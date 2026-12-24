import { describe, expect, test } from "bun:test";

import { groupRefocusPieces, splitRefocusPieces } from "./text-refocus-chunks";

describe("splitRefocusPieces", () => {
	test("keeps each word with the space after it", () => {
		expect(splitRefocusPieces("Um filme lindo.")).toEqual([
			"Um ",
			"filme ",
			"lindo.",
		]);
	});

	test("splits scripts that have no spaces into short runs", () => {
		expect(splitRefocusPieces("素晴らしい映画でした。").length).toBeGreaterThan(
			2,
		);
	});

	test("gives the exact text back when joined", () => {
		for (const text of [
			"",
			"  leading and trailing \n\n",
			"Line one\n\nLine two — “quoted” 🎬 fin",
			"とても良い movie です。\n最高！",
			"ภาพยนตร์ที่ดีมาก",
			"فيلم رائع جدا",
		]) {
			expect(splitRefocusPieces(text).join("")).toBe(text);
		}
	});
});

describe("groupRefocusPieces", () => {
	test("joins neighbours and keeps the remainder", () => {
		expect(groupRefocusPieces(["a ", "b ", "c"], 2)).toEqual(["a b ", "c"]);
	});

	test("never groups by less than one", () => {
		expect(groupRefocusPieces(["a", "b"], 0)).toEqual(["a", "b"]);
	});
});
