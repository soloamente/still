/** Catalogue / people / games mode shown in the search-dialog Tab chip. */
export type SearchDialogListingKind =
	| "movie"
	| "tv"
	| "people"
	| "game"
	| "music";

/** Movies and shows only — genre and studio filters stay on those catalogues. */
export type SearchDialogCatalogueKind = "movie" | "tv";

/** Tab cycles Movies → Shows → People → Games → Music → Movies. */
export function cycleSearchListingKind(
	kind: SearchDialogListingKind,
): SearchDialogListingKind {
	switch (kind) {
		case "movie":
			return "tv";
		case "tv":
			return "people";
		case "people":
			return "game";
		case "game":
			return "music";
		case "music":
			return "movie";
		default: {
			const _exhaustive: never = kind;
			return _exhaustive;
		}
	}
}

/** Next Tab target label for the media chip / aria. */
export function searchDialogListingKindLabel(
	kind: SearchDialogListingKind,
): string {
	switch (kind) {
		case "movie":
			return "Movies";
		case "tv":
			return "Shows";
		case "people":
			return "People";
		case "game":
			return "Games";
		case "music":
			return "Music";
		default: {
			const _exhaustive: never = kind;
			return _exhaustive;
		}
	}
}

/** Narrow people and games out for film and TV genre filters. Game studios use their own rail. */
export function searchDialogCatalogueKind(
	kind: SearchDialogListingKind,
): SearchDialogCatalogueKind {
	return kind === "tv" ? "tv" : "movie";
}
