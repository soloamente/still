/** Discover fetch options shared by movie and TV catalogue tag search. */
export type CatalogueTagDiscoverOpts = {
	companyId?: number;
	/** Shows only. */
	networkId?: number;
	/** TMDb watch provider ids — server applies flatrate + Settings watch region. */
	providerIds?: number[];
	genreIds?: number[];
	keywordIds?: number[];
	/** Server `?adult=only`: the Adult tag. */
	adultOnly?: boolean;
	sortBy: string;
	q?: string;
};

export type CatalogueTagSearchPlan =
	| {
			mode: "discover";
			listingKind: "movie" | "tv";
			opts: CatalogueTagDiscoverOpts;
	  }
	| {
			mode: "search";
			listingKind: "movie" | "tv";
			q: string;
			companyId?: number;
	  }
	| { mode: "none" };

/**
 * Decide whether structured ⌘K tag search should hit discover (strict AND) or legacy `/search`.
 * When genre, keyword, or studio filters exist, always prefer discover — including with free text.
 */
export function planCatalogueTagSearch(input: {
	q: string;
	listingKind: "movie" | "tv";
	studioId: number | null;
	networkId?: number | null;
	streamingProviderId: number | null;
	genreIds: number[];
	keywordIds: number[];
	adultOnly?: boolean;
}): CatalogueTagSearchPlan {
	const q = input.q.trim();
	const hasDiscoverFilters =
		input.studioId != null ||
		input.networkId != null ||
		input.streamingProviderId != null ||
		input.genreIds.length > 0 ||
		input.keywordIds.length > 0 ||
		input.adultOnly === true;

	if (hasDiscoverFilters) {
		return {
			mode: "discover",
			listingKind: input.listingKind,
			opts: {
				companyId: input.studioId ?? undefined,
				networkId: input.networkId ?? undefined,
				providerIds:
					input.streamingProviderId != null
						? [input.streamingProviderId]
						: undefined,
				genreIds: input.genreIds.length > 0 ? input.genreIds : undefined,
				keywordIds: input.keywordIds.length > 0 ? input.keywordIds : undefined,
				adultOnly: input.adultOnly || undefined,
				sortBy: "popularity.desc",
				q: q || undefined,
			},
		};
	}

	if (!q) {
		return { mode: "none" };
	}

	return {
		mode: "search",
		listingKind: input.listingKind,
		q,
		companyId: input.studioId ?? undefined,
	};
}
