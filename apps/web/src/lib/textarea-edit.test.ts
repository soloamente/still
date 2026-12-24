import { describe, expect, test } from "bun:test";

import {
	fitsAfterReplace,
	pastedRange,
	taggableSelection,
} from "@/lib/textarea-edit";

describe("taggableSelection", () => {
	test("drops the spaces a double-click picks up", () => {
		expect(taggableSelection("I love Dune a lot", 7, 12)).toEqual({
			start: 7,
			end: 11,
			text: "Dune",
		});
	});

	test("refuses text a stored tag can't hold", () => {
		const refuse = (body: string) =>
			expect(taggableSelection(body, 0, body.length)).toBeNull();
		refuse("   ");
		refuse("two\nlines");
		refuse("a [bracket]");
		refuse("https://imdb.com/title/tt1160419");
		refuse("a".repeat(81));
	});

	test("refuses a selection that touches an existing tag", () => {
		const body = "See #[Dune](/movies/1) now";
		expect(taggableSelection(body, 6, 10)).toBeNull();
		expect(taggableSelection(body, 0, 8)).toBeNull();
		expect(taggableSelection(body, 23, 26)?.text).toBe("now");
		expect(taggableSelection(body, 0, 4)?.text).toBe("See");
	});
});

test("counts the text a swap removes before checking the limit", () => {
	const range = { start: 0, end: 4 };
	expect(fitsAfterReplace("LINK", range, "TITLE", 5)).toBe(true);
	expect(fitsAfterReplace("LINK", range, "TITLES", 5)).toBe(false);
	expect(fitsAfterReplace("LINK", range, "TITLES", undefined)).toBe(true);
});

describe("pastedRange", () => {
	test("finds the paste just before the caret", () => {
		expect(pastedRange("ab LINK cd", 7, "LINK")).toEqual({ start: 3, end: 7 });
	});

	test("counts Windows line breaks the way a text field stores them", () => {
		expect(pastedRange("a\nb", 3, "a\r\nb")).toEqual({ start: 0, end: 3 });
	});

	test("gives up when the field cut the paste short", () => {
		expect(pastedRange("LIN", 3, "LINK")).toBeNull();
		expect(pastedRange("", 0, "")).toBeNull();
	});
});
