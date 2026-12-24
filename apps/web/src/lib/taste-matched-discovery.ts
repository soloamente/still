/** Mirrors `apps/server/src/lib/taste-matched-discovery.ts` for home rail UI. */

/** Minimum visible taste-rail titles (ST.4) — hide section below this count. */
export const TASTE_MATCH_MIN_RESULTS = 6;

/** Maximum in-memory taste queue depth — re-exported from queue helpers. */
export { TASTE_MATCH_TARGET_RESULTS } from "./taste-match-queue";

export type TasteMatchMovie = {
	tmdbId: number;
	title: string;
	posterPath: string | null;
	backdropPath?: string | null;
	year: number | null;
	communityAverage?: number | null;
	communityRatingsCount?: number;
	trailerKey?: string | null;
	trailerSite?: string | null;
	festivalIcon?: string | null;
	logoPath?: string | null;
	/** First two TMDb genre names for the hero meta line. */
	genres?: string[];
	/** Catalogue overview shown under the hero meta line. */
	overview?: string | null;
	/** Short release date, e.g. "Mar 7, 2014". */
	releaseLabel?: string | null;
	/** Subscription service in the patron's watch region, when one has it. */
	streamingProvider?: { providerName: string; logoPath: string | null } | null;
	/** The patron's own liked titles closest to this one, best first. Three at most. */
	becauseOf?: {
		tmdbId: number;
		title: string;
		posterPath: string | null;
	}[];
	/**
	 * MMR score on ranked for-you rows. The hero uses it to compare a film
	 * with a show. Rows that have not been ranked omit it.
	 */
	score?: number;
	/**
	 * Movie payloads omit this. TV for-you stamps `"tv"` so clients can tell
	 * a show id from a film id in the same `movies` array.
	 */
	mediaKind?: "movie" | "tv";
};

export type TasteMatchedDiscoveryPayload = {
	coldStart: boolean;
	genrePhrase: string | null;
	movies: TasteMatchMovie[];
	/** Watchlist ∪ diary ids from `GET /api/taste/for-you` for client reconciliation. */
	consumedTmdbIds?: number[];
	/**
	 * TV for-you only. `few-shows` is under 10 logged shows, `thin-pool` is
	 * under 6 ranked titles, `ready` means the series rail can pick. Movie
	 * payloads omit this.
	 */
	seriesGate?: "ready" | "few-shows" | "thin-pool";
};

export function tasteMatchedRailTitle(genrePhrase: string | null): string {
	if (genrePhrase?.trim()) {
		return `Because you gravitate toward ${genrePhrase}`;
	}
	return "Because of your taste";
}

/** Client-side guard — mirrors server filter when RSC payload is stale. */
export function reconcileTasteMatchMovies(
	movies: TasteMatchMovie[],
	consumedTmdbIds?: number[],
): TasteMatchMovie[] {
	if (!consumedTmdbIds?.length) return movies;
	const consumed = new Set(consumedTmdbIds);
	return movies.filter((row) => !consumed.has(row.tmdbId));
}
