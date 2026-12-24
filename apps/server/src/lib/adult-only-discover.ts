const HENTAI_KEYWORD_ID = 198385;

/**
 * TMDb discover has no "adult only" filter, so the Adult search tag goes by
 * keyword. Checked against live results: broader words such as "erotic",
 * "ecchi" and "sexploitation" mostly return ordinary films.
 */
export const ADULT_KEYWORD_IDS = [
	155477, // softcore
	159551, // pink film
	HENTAI_KEYWORD_ID,
	375524, // hardcore
	387812, // gay porn
	389641, // porn
];

/**
 * Keywords for an adult-only discover. TMDb matches either all keywords or any
 * of them, never a mix, so another keyword (Anime) is paired with hentai.
 */
export function adultOnlyKeywordFilter(keywordIds: number[]): {
	withKeywords?: number[];
	withAnyKeywords?: number[];
} {
	if (keywordIds.length === 0) return { withAnyKeywords: ADULT_KEYWORD_IDS };
	return { withKeywords: [...keywordIds, HENTAI_KEYWORD_ID] };
}
