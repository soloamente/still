import { describe, expect, test } from "bun:test";

import {
	searchDialogEmptyStateAction,
	searchDialogEmptyStateCopy,
} from "./search-dialog-empty-state";

const typed = { hasQuery: true, hasFilters: false } as const;

describe("searchDialogEmptyStateCopy", () => {
	test("every section has its own title", () => {
		const titles = (["movie", "tv", "game", "people", "lists"] as const).map(
			(mode) => searchDialogEmptyStateCopy({ mode, ...typed }).title,
		);
		expect(new Set(titles).size).toBe(5);
	});

	test("blames the filters when filter pills narrow the search", () => {
		expect(
			searchDialogEmptyStateCopy({
				mode: "movie",
				hasQuery: true,
				hasFilters: true,
			}).title,
		).toBe("Nothing fits every filter");
	});

	test("tells a patron without lists apart from a list search with no match", () => {
		const none = searchDialogEmptyStateCopy({
			mode: "lists",
			hasQuery: false,
			hasFilters: false,
		});
		const noMatch = searchDialogEmptyStateCopy({ mode: "lists", ...typed });
		expect(none.title).toBe("No lists yet");
		expect(noMatch.title).toBe("None of your lists match");
	});
});

describe("searchDialogEmptyStateAction", () => {
	test("offers the People tab when a member matches", () => {
		const action = (memberMatchCount: number) =>
			searchDialogEmptyStateAction({
				mode: "movie",
				...typed,
				memberMatchCount,
			});
		expect(action(1)).toEqual({
			kind: "see-people",
			label: "See 1 member who matches",
		});
		expect(action(3)?.label).toBe("See 3 members who match");
		expect(action(0)?.kind).toBe("clear-search");
	});

	test("never offers the People tab from the People tab", () => {
		expect(
			searchDialogEmptyStateAction({
				mode: "people",
				...typed,
				memberMatchCount: 2,
			})?.kind,
		).toBe("clear-search");
	});

	test("clears filters first when they narrow the search", () => {
		expect(
			searchDialogEmptyStateAction({
				mode: "game",
				hasQuery: true,
				hasFilters: true,
				memberMatchCount: 2,
			})?.kind,
		).toBe("clear-filters");
	});

	test("offers nothing when there is nothing to clear", () => {
		expect(
			searchDialogEmptyStateAction({
				mode: "movie",
				hasQuery: false,
				hasFilters: false,
				memberMatchCount: 0,
			}),
		).toBeNull();
	});
});
