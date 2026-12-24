export type CuratedTagSlug = "anime" | "adult";

export interface CuratedTagDef {
	slug: CuratedTagSlug;
	label: string;
	aliases: string[];
	movie: { genreIds: number[]; keywordIds: number[] };
	tv: { genreIds: number[]; keywordIds: number[] };
	/** Finds adult titles only, and is offered only with "Show adult content" on. */
	adultOnly?: boolean;
}

/** TMDb ids — verify against genre list endpoints when tuning results. */
export const SEARCH_CURATED_TAGS: CuratedTagDef[] = [
	{
		slug: "anime",
		label: "Anime",
		aliases: ["anime", "ani"],
		movie: { genreIds: [16], keywordIds: [210024] },
		tv: { genreIds: [16], keywordIds: [210024] },
	},
	{
		slug: "adult",
		label: "Adult",
		aliases: ["adult", "nsfw", "18+"],
		// The server picks the TMDb keywords; games go by IGDB's Erotic theme.
		movie: { genreIds: [], keywordIds: [] },
		tv: { genreIds: [], keywordIds: [] },
		adultOnly: true,
	},
];

/** Prefix-match curated shortcuts for the token field. */
export function findCuratedSuggestions(
	token: string,
	showsAdultContent = false,
): CuratedTagDef[] {
	const q = token.trim().toLowerCase();
	if (!q) return [];
	return SEARCH_CURATED_TAGS.filter(
		(c) =>
			(showsAdultContent || !c.adultOnly) &&
			(c.label.toLowerCase().startsWith(q) ||
				c.aliases.some((a) => a.startsWith(q))),
	);
}

export function curatedTagBySlug(slug: string): CuratedTagDef | undefined {
	return SEARCH_CURATED_TAGS.find((c) => c.slug === slug);
}
