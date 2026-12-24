import { describe, expect, test } from "bun:test";

import {
	acceptsSearchCompletion,
	searchCompletionSuffix,
} from "@/lib/search-completion";

describe("searchCompletionSuffix", () => {
	test("finishes the first name that starts with the text", () => {
		expect(
			searchCompletionSuffix("interst", ["Internal", "Interstellar"]),
		).toBe("ellar");
		expect(searchCompletionSuffix("GRETA g", ["Greta Gerwig"])).toBe("erwig");
	});

	test("sees through accents without rewriting what was typed", () => {
		expect(searchCompletionSuffix("amel", ["Amélie"])).toBe("ie");
	});

	test("drops results that no longer fit the text", () => {
		expect(searchCompletionSuffix("inters", ["Internal", "Interview"])).toBe(
			"",
		);
	});

	test("says nothing for one letter, a full title or a leading space", () => {
		expect(searchCompletionSuffix("i", ["Interstellar"])).toBe("");
		expect(searchCompletionSuffix("dune", ["Dune"])).toBe("");
		expect(searchCompletionSuffix(" du", ["Dune"])).toBe("");
		expect(searchCompletionSuffix("  ", ["  x"])).toBe("");
	});

	test("stops once the text is already a whole name", () => {
		expect(
			searchCompletionSuffix("interstellar", [
				"Interstellar: Nolan's Odyssey",
				"Interstellar",
			]),
		).toBe("");
	});

	test("completes Japanese by whole characters", () => {
		expect(searchCompletionSuffix("千と", ["千と千尋の神隠し"])).toBe(
			"千尋の神隠し",
		);
	});
});

describe("acceptsSearchCompletion", () => {
	const press = (over: object) =>
		acceptsSearchCompletion({
			key: "Tab",
			hasModifier: false,
			isComposing: false,
			caretAtEnd: true,
			...over,
		});

	test("takes Tab and the right arrow at the end of the text", () => {
		expect(press({})).toBe(true);
		expect(press({ key: "ArrowRight" })).toBe(true);
	});

	test("leaves Enter, other arrows, mid-text carets and composing alone", () => {
		expect(press({ key: "Enter" })).toBe(false);
		expect(press({ key: "ArrowDown" })).toBe(false);
		expect(press({ key: "ArrowRight", caretAtEnd: false })).toBe(false);
		expect(press({ isComposing: true })).toBe(false);
		expect(press({ hasModifier: true })).toBe(false);
	});
});
