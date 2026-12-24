import type { ListKind } from "@still/db";

export type SearchGameHit = {
	listingKind: "game";
	igdbId: number;
	title: string;
	coverUrl: string | null;
	href: string;
	/** The cover may be explicit; the web app blurs it unless that is turned off. */
	nsfw: boolean;
};

export type SearchListHit = {
	id: string;
	title: string;
	kind: ListKind;
	coverUrl: string | null;
	href: string;
};

export function buildGameSearchHit(row: {
	igdbId: number;
	title: string;
	coverUrl: string | null;
	nsfw?: boolean;
}): SearchGameHit {
	return {
		listingKind: "game",
		igdbId: row.igdbId,
		title: row.title,
		coverUrl: row.coverUrl,
		href: `/games/${row.igdbId}`,
		nsfw: row.nsfw === true,
	};
}

export function buildListSearchHit(row: {
	id: string;
	title: string;
	kind?: ListKind | null;
	coverUrl?: string | null;
}): SearchListHit {
	const kind: ListKind = row.kind === "games" ? "games" : "movies";
	return {
		id: row.id,
		title: row.title,
		kind,
		coverUrl: row.coverUrl ?? null,
		href: kind === "games" ? `/lists/${row.id}` : `/lists/${row.id}`,
	};
}

/**
 * When the Games media pill is active, catalogue text search should query games
 * only — not TMDb films or shows.
 */
export function shouldSearchGamesOnly(
	listingKind: "movie" | "tv" | "game" | "people",
): boolean {
	return listingKind === "game";
}

export function filterGameSearchRows<
	T extends { listingKind?: string; tmdbId?: number },
>(rows: readonly T[]): T[] {
	return rows.filter((row) => row.listingKind === "game" || row.tmdbId == null);
}
