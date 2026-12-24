/** Title being added from detail hero or catalogue radial. */
export type AddToListMedia =
	| {
			listingKind: "movie" | "tv";
			tmdbId: number;
			title: string;
			/** Shown in the confirmation. */
			posterUrl?: string | null;
	  }
	| {
			listingKind: "game";
			gameId: number;
			title: string;
			/** Shown in the confirmation. */
			posterUrl?: string | null;
	  };

export function addToListListKindQuery(
	media: AddToListMedia,
): "movies" | "games" {
	return media.listingKind === "game" ? "games" : "movies";
}

export function addToListItemPostBody(media: AddToListMedia) {
	if (media.listingKind === "game") return { gameId: media.gameId };
	return media.listingKind === "movie"
		? { movieId: media.tmdbId }
		: { tvId: media.tmdbId };
}
