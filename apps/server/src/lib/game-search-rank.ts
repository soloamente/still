/** Case, accents and punctuation don't matter when matching a typed title. */
function titleWords(text: string): string[] {
	return text
		.normalize("NFD")
		.replace(/\p{Mark}/gu, "")
		.toLowerCase()
		.split(/[^\p{Letter}\p{Number}]+/u)
		.filter(Boolean);
}

/** Ratings that make a game one people are likely to mean. */
const WELL_KNOWN_RATINGS = 50;

/**
 * An exact title leads, unless hardly anyone has rated it and a famous game
 * also fits: "zelda" means the series, not the 1989 game with that name.
 */
function matchTier(
	title: string,
	query: readonly string[],
	ratings: number,
): number {
	const words = titleWords(title);
	const isWellKnown = ratings >= WELL_KNOWN_RATINGS;
	if (words.join(" ") === query.join(" ")) return isWellKnown ? 4 : 2;
	const hasEveryWord = query.every((typed) =>
		words.some((word) => word.startsWith(typed)),
	);
	if (!hasEveryWord) return 0;
	return isWellKnown ? 3 : 1;
}

/**
 * Puts the game someone most likely means first: the best title match, then the
 * one more people have rated (`popularity` on a searched row). IGDB's own order often leads with an obscure one.
 */
export function rankGameMatches<
	T extends { title: string; popularity: number | null },
>(query: string, rows: readonly T[]): T[] {
	const typed = titleWords(query);
	if (typed.length === 0) return [...rows];
	return rows
		.map((row) => {
			const ratings = row.popularity ?? 0;
			return { row, ratings, tier: matchTier(row.title, typed, ratings) };
		})
		.toSorted((a, b) => b.tier - a.tier || b.ratings - a.ratings)
		.map(({ row }) => row);
}
