import { hasEroticTheme } from "./game-catalogue";

/**
 * Films and shows whose artwork may be explicit. TMDb marks pornography and
 * hentai `adult`, and erotic films `softcore`. Its `softcore` flag is newer and
 * set by editors, so older erotic films often lack it: `adult-keyword-titles`
 * covers those.
 */
export function isNsfwTmdbSummary(row: {
	adult?: boolean | null;
	softcore?: boolean | null;
}): boolean {
	return row.adult === true || row.softcore === true;
}

/** IGDB's Erotic theme, or an ESRB Adults Only rating. Violence alone is not NSFW. */
export function isNsfwGame(game: {
	adultsOnly: boolean;
	themes: readonly string[];
}): boolean {
	return game.adultsOnly || hasEroticTheme(game.themes);
}

/** Adds `nsfw` to each row. `knownAdultIds` are titles our own tables mark adult. */
export function markNsfwRows<
	T extends { id: number; adult?: boolean | null; softcore?: boolean | null },
>(
	rows: readonly T[],
	knownAdultIds: ReadonlySet<number> = new Set(),
): (T & { nsfw: boolean })[] {
	return rows.map((row) => ({
		...row,
		nsfw: isNsfwTmdbSummary(row) || knownAdultIds.has(row.id),
	}));
}
