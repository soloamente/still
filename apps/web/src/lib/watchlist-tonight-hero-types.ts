import { type SuggestionItem, tmdbSuggestionArt } from "@/lib/suggestion-item";
import { tmdbLogoUrlFromPath } from "@/lib/tmdb-logo-url";
import type { WatchlistLobbyRowWithListing } from "@/lib/watchlist-lobby-order";
import type { WatchlistReasonKind } from "@/lib/watchlist-tile-analytics";

/** One ranked save in the Watch tonight row. */
export type WatchlistTonightHeroPick = {
	listingKind: "movie" | "tv";
	tmdbId: number;
	/** Drawn as is by the row. Logo and trailer arrive once the card is near. */
	card: SuggestionItem;
	tonightReason: string | null;
	tonightReasonKind: WatchlistReasonKind | null;
};

export type WatchlistTonightHeroPayload = {
	pool: WatchlistTonightHeroPick[];
	failed: boolean;
	/** Patron watch region signal from `GET /api/watchlist`. */
	region: string | null | undefined;
};

/** The row mixes films and shows, and TMDb reuses ids between them. */
function tonightCardId(listingKind: "movie" | "tv", tmdbId: number): number {
	return listingKind === "tv" ? -tmdbId : tmdbId;
}

/** Map a joined watchlist row into a hero pick. */
export function watchlistRowToTonightHeroPick(
	row: WatchlistLobbyRowWithListing,
): WatchlistTonightHeroPick {
	const listing = row.movie ?? row.tv;
	if (!listing) {
		throw new Error("watchlistRowToTonightHeroPick: row missing listing");
	}
	const listingKind = row.tv != null ? "tv" : "movie";
	const { tmdbId } = listing;
	return {
		listingKind,
		tmdbId,
		card: {
			id: tonightCardId(listingKind, tmdbId),
			listing: { media: listingKind, id: tmdbId },
			href: listingKind === "tv" ? `/tv/${tmdbId}` : `/movies/${tmdbId}`,
			title: listing.title,
			art: tmdbSuggestionArt(listing.backdropPath, listing.posterPath),
			logoUrl: null,
			facts: [
				...(listing.year != null ? [String(listing.year)] : []),
				...(listing.genres ?? []),
			],
			provider: row.streaming_provider_name
				? {
						name: row.streaming_provider_name,
						logoUrl: tmdbLogoUrlFromPath(
							row.streaming_provider_logo_path,
							"w154",
						),
					}
				: null,
			trailer: null,
			video: null,
		},
		tonightReason: row.tonight_reason ?? null,
		tonightReasonKind: row.tonight_reason_kind ?? null,
	};
}

/**
 * Picks still in the row: not logged, and not put off for today. When every
 * save has been put off, they all come back.
 */
export function visibleTonightPicks(
	pool: readonly WatchlistTonightHeroPick[],
	loggedCardIds: readonly number[],
	skippedTmdbIds: readonly number[],
): WatchlistTonightHeroPick[] {
	const open = pool.filter((pick) => !loggedCardIds.includes(pick.card.id));
	const forToday = open.filter((pick) => !skippedTmdbIds.includes(pick.tmdbId));
	return forToday.length > 0 ? forToday : open;
}

/**
 * Line above the title. The service itself shows beside the year, so an
 * "available" reason is not repeated here.
 */
export function tonightEyebrow(
	pick: WatchlistTonightHeroPick,
	isTonight: boolean,
): string | null {
	const reason =
		pick.tonightReasonKind === "available" ? null : pick.tonightReason;
	if (!isTonight) return reason;
	return reason ? `Watch tonight · ${reason}` : "Watch tonight";
}
