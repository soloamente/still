/** Facts on a game page that search can filter by: `facet=genre:Adventure`. */

export type GameSearchFacet = {
	kind: "genre" | "theme" | "engine" | "mode" | "perspective" | "age";
	value: string;
};

const NAME_FIELDS = {
	genre: "genres.name",
	theme: "themes.name",
	engine: "game_engines.name",
	mode: "game_modes.name",
	perspective: "player_perspectives.name",
} as const;

/**
 * IGDB `age_rating_categories` ids. A label alone is ambiguous: a game rated
 * "18" by one board and anything by another would match both conditions.
 */
const AGE_RATING_IDS: Readonly<Record<string, number>> = {
	"ESRB RP": 1,
	"ESRB EC": 2,
	"ESRB E": 3,
	"ESRB E10+": 4,
	"ESRB T": 5,
	"ESRB M": 6,
	"ESRB AO": 7,
	"PEGI 3": 8,
	"PEGI 7": 9,
	"PEGI 12": 10,
	"PEGI 16": 11,
	"PEGI 18": 12,
};

function isNameKind(kind: string): kind is keyof typeof NAME_FIELDS {
	return Object.hasOwn(NAME_FIELDS, kind);
}

const MAX_FACETS = 6;
const MAX_VALUE_LENGTH = 80;

/** Unknown kinds, unknown ratings and odd text drop out instead of erroring. */
export function parseGameSearchFacets(
	raw: readonly string[],
): GameSearchFacet[] {
	return raw.slice(0, MAX_FACETS).flatMap((entry): GameSearchFacet[] => {
		const split = entry.indexOf(":");
		const kind = entry.slice(0, split);
		const value = entry.slice(split + 1).trim();
		if (split < 1 || !value || value.length > MAX_VALUE_LENGTH) return [];
		if (/\p{Cc}/u.test(value)) return [];
		if (kind === "age") {
			return Object.hasOwn(AGE_RATING_IDS, value) ? [{ kind, value }] : [];
		}
		return isNameKind(kind) ? [{ kind, value }] : [];
	});
}

/** One IGDB `where` condition per facet; the caller joins them with `&`. */
export function gameSearchFacetConditions(
	facets: readonly GameSearchFacet[],
): string[] {
	return facets.map(({ kind, value }) => {
		if (kind === "age") {
			return `age_ratings.rating_category = ${AGE_RATING_IDS[value] ?? 0}`;
		}
		const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
		return `${NAME_FIELDS[kind]} = "${escaped}"`;
	});
}
