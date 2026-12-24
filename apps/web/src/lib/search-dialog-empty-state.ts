import type { SearchDialogResultMode } from "./search-dialog-results-copy";

export type SearchDialogEmptyStateCopy = {
	title: string;
	description: string;
};

/** No-results copy for one ⌘K section. */
export function searchDialogEmptyStateCopy({
	mode,
	hasQuery,
	hasFilters,
}: {
	mode: SearchDialogResultMode;
	hasQuery: boolean;
	/** Studio, streaming, genre or curated pills are narrowing the search. */
	hasFilters: boolean;
}): SearchDialogEmptyStateCopy {
	if (mode === "lists") {
		return hasQuery
			? {
					title: "None of your lists match",
					description: "This looks through the titles of lists you made.",
				}
			: {
					title: "No lists yet",
					description: "Lists you make will show up here.",
				};
	}
	if (hasFilters) {
		return {
			title: "Nothing fits every filter",
			description: "Take one away to see more.",
		};
	}
	switch (mode) {
		case "movie":
			return {
				title: "No movies by that title",
				description: "Check the spelling, or try the original title.",
			};
		case "tv":
			return {
				title: "No shows by that title",
				description: "Check the spelling, or try the original title.",
			};
		case "game":
			return {
				title: "No games by that title",
				description: "Check the spelling, or leave out the edition.",
			};
		case "music":
			return {
				title: "No music by that name",
				description: "Check the spelling, or add the artist's name.",
			};
		case "people":
			return {
				title: "No one by that name",
				description: "Try a full name, or a Sense @handle.",
			};
		default: {
			const _exhaustive: never = mode;
			return _exhaustive;
		}
	}
}

export type SearchDialogEmptyStateAction =
	| { kind: "clear-filters"; label: string }
	| { kind: "see-people"; label: string }
	| { kind: "open-lists"; label: string }
	| { kind: "clear-search"; label: string };

/** The one next step worth offering when a section has no results. */
export function searchDialogEmptyStateAction({
	mode,
	hasQuery,
	hasFilters,
	memberMatchCount,
}: {
	mode: SearchDialogResultMode;
	hasQuery: boolean;
	hasFilters: boolean;
	/** Sense patrons matching the typed text, for sections other than People. */
	memberMatchCount: number;
}): SearchDialogEmptyStateAction | null {
	if (mode === "lists") {
		return hasQuery
			? { kind: "clear-search", label: "Show all my lists" }
			: { kind: "open-lists", label: "Go to lists" };
	}
	if (hasFilters) return { kind: "clear-filters", label: "Clear filters" };
	if (mode !== "people" && memberMatchCount > 0) {
		return {
			kind: "see-people",
			label:
				memberMatchCount === 1
					? "See 1 member who matches"
					: `See ${memberMatchCount} members who match`,
		};
	}
	return hasQuery ? { kind: "clear-search", label: "Clear search" } : null;
}
