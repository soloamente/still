/** Title being added from detail hero or catalogue radial. */
export type AddToListMedia =
	| {
			listingKind: "movie" | "tv";
			tmdbId: number;
			title: string;
	  }
	| {
			listingKind: "game";
			gameId: number;
			title: string;
	  };

export function addToListEntityLabel(
	listingKind: AddToListMedia["listingKind"],
): "Film" | "Show" | "Game" {
	if (listingKind === "movie") return "Film";
	if (listingKind === "tv") return "Show";
	return "Game";
}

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
