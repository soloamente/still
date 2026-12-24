import type { GameForYouPick } from "@/lib/games-for-you-client";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import type { TasteMatchMovie } from "@/lib/taste-matched-discovery";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

/** One of the patron's own titles that a suggestion is similar to. */
export type SuggestionReasonTitle = {
	id: number;
	title: string;
	href: string;
	coverUrl: string;
};

/** Games without a cover are left out: the cover is all that is shown. */
export function gameReasonTitles(
	pick: Pick<GameForYouPick, "becauseOf">,
): SuggestionReasonTitle[] {
	return (pick.becauseOf ?? []).flatMap((game) =>
		game.coverUrl
			? [
					{
						id: game.igdbId,
						title: game.title,
						href: `/games/${game.igdbId}`,
						coverUrl: igdbPosterDisplayUrl(game.coverUrl),
					},
				]
			: [],
	);
}

export function filmReasonTitles(
	film: Pick<TasteMatchMovie, "becauseOf">,
	media: "movie" | "tv",
): SuggestionReasonTitle[] {
	return (film.becauseOf ?? []).flatMap(({ tmdbId, title, posterPath }) => {
		const coverUrl = tmdbPosterUrlFromPath(posterPath, "w185");
		return coverUrl
			? [
					{
						id: tmdbId,
						title,
						href: `/${media === "tv" ? "tv" : "movies"}/${tmdbId}`,
						coverUrl,
					},
				]
			: [];
	});
}
