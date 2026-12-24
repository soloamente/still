import type { CircleMedia } from "@/lib/circle-verdict";
import type { HeroSteamVideo } from "@/lib/game-hero-clips";
import type { TasteMatchMovie } from "@/lib/taste-matched-discovery";
import { tmdbBackdropUrlFromPath } from "@/lib/tmdb-backdrop-url";
import { tmdbLogoUrlFromPath } from "@/lib/tmdb-logo-url";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

/** What one wide suggestion card draws, whatever the medium. */
export type SuggestionItem = {
	/** Unique in its row. */
	id: number;
	/** The title itself. Catalogues reuse ids, so it takes both. */
	listing: { media: CircleMedia; id: number };
	href: string;
	title: string;
	art: SuggestionArt | null;
	logoUrl: string | null;
	/** Short words under the title, such as the year and genres. */
	facts: readonly string[];
	provider: { name: string; logoUrl: string | null } | null;
	trailer: { key: string; site: string | null } | null;
	/** Steam video. Plays in place of a trailer. */
	video: HeroSteamVideo | null;
};

export type SuggestionArt = {
	/** Also the picture the card's colour is sampled from. */
	small: string;
	/** Sharper copy of the same picture for wide screens. */
	large: string | null;
};

export function tmdbSuggestionArt(
	backdropPath: string | null | undefined,
	posterPath: string | null | undefined,
): SuggestionArt | null {
	const small =
		tmdbBackdropUrlFromPath(backdropPath, "w780") ??
		tmdbPosterUrlFromPath(posterPath, "w780");
	if (!small) return null;
	return { small, large: tmdbBackdropUrlFromPath(backdropPath, "w1280") };
}

export function suggestionItemFromFilm(
	film: TasteMatchMovie,
	media: "movie" | "tv",
): SuggestionItem {
	const provider = film.streamingProvider;
	return {
		id: film.tmdbId,
		listing: { media, id: film.tmdbId },
		href: `/${media === "tv" ? "tv" : "movies"}/${film.tmdbId}`,
		title: film.title,
		art: tmdbSuggestionArt(film.backdropPath, film.posterPath),
		logoUrl: tmdbLogoUrlFromPath(film.logoPath, "w500"),
		facts: [
			...(film.year != null ? [String(film.year)] : []),
			...(film.genres ?? []).slice(0, 2),
		],
		provider: provider
			? {
					name: provider.providerName,
					logoUrl: tmdbLogoUrlFromPath(provider.logoPath, "w154"),
				}
			: null,
		trailer: film.trailerKey
			? { key: film.trailerKey, site: film.trailerSite ?? null }
			: null,
		video: null,
	};
}

/** The active card and its neighbours: the ones worth loading extras for. */
export function nearbySuggestionIds(
	order: readonly number[],
	activeId: number | null,
	reach: number,
): number[] {
	const index = activeId == null ? -1 : order.indexOf(activeId);
	if (index < 0) return [];
	return order.slice(Math.max(0, index - reach), index + reach + 1);
}
