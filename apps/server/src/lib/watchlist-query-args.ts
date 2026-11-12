/**
 * Pure query-arg helpers for `GET /api/watchlist` pagination + sort. Kept separate
 * from the route so the parsing/clamp/offset math is unit-testable without a DB.
 */
/**
 * `tonight` / `available` are the decision-engine modes; `continue` is web-only
 * (served by `/api/tv-watch/me`), so it falls back to `latest_added` here.
 */
export type WatchlistOrder =
	| "tonight"
	| "available"
	| "latest_added"
	| "earliest_added"
	| "title_az";

export const WATCHLIST_DEFAULT_LIMIT = 24;
export const WATCHLIST_MAX_LIMIT = 60;

export function parseWatchlistPage(raw: string | undefined): number {
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 1) return 1;
	return Math.floor(n);
}

export function parseWatchlistLimit(raw: string | undefined): number {
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 1) return WATCHLIST_DEFAULT_LIMIT;
	return Math.min(Math.floor(n), WATCHLIST_MAX_LIMIT);
}

/** Movies · TV slice on Saved watchlist — default shows both. */
export type WatchlistListingMedia = "all" | "movie" | "tv";

export function parseWatchlistListingMedia(
	raw: string | undefined,
): WatchlistListingMedia {
	if (raw === "movie" || raw === "tv") return raw;
	return "all";
}

export function parseWatchlistOrder(raw: string | undefined): WatchlistOrder {
	if (
		raw === "tonight" ||
		raw === "available" ||
		raw === "earliest_added" ||
		raw === "title_az" ||
		raw === "latest_added"
	) {
		return raw;
	}
	return "latest_added";
}

export function watchlistOffset(page: number, limit: number): number {
	return Math.max(0, (page - 1) * limit);
}

export function watchlistTotalPages(total: number, limit: number): number {
	if (total <= 0 || limit <= 0) return 0;
	return Math.ceil(total / limit);
}

/**
 * Page window from a `LIMIT limit+1` fetch. Avoids a second `COUNT(*)` that
 * must scan the whole hide-watched watchlist just to know whether to load more.
 */
export function watchlistLookaheadPageMeta(args: {
	page: number;
	limit: number;
	fetchedCount: number;
}): { visibleCount: number; hasMore: boolean; totalPages: number } {
	const hasMore = args.fetchedCount > args.limit;
	const visibleCount = Math.min(args.fetchedCount, args.limit);
	const totalPages =
		visibleCount === 0
			? args.page === 1
				? 0
				: args.page - 1
			: hasMore
				? args.page + 1
				: args.page;
	return { visibleCount, hasMore, totalPages };
}
