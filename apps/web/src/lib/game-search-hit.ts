import type { CatalogTextSearchHit } from "@/lib/use-catalog-text-search";

/** One row of `GET /api/games/search`. */
export type GameSearchHit = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
	/** Missing on responses cached before the flag existed. */
	nsfw?: boolean;
};

export function gameSearchHitToCatalogHit(
	row: GameSearchHit,
): CatalogTextSearchHit {
	return {
		id: row.igdbId,
		title: row.title,
		poster_url: row.coverUrl,
		nsfw: row.nsfw === true,
	};
}
