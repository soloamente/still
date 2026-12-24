/**
 * Why a suggestion fits: the patron's own well-liked titles that are closest to
 * it. Taste picks are scored against the whole diary, not one title, so this
 * compares genres, language and year afterwards.
 */

/** Covers in the "Similar to" stack on a pick. */
const MAX_REASON_TITLES = 3;
/** Stored tenths: 7.0 and up counts as liked. */
const LIKED_RATING = 70;
/** Shared genres out of all genres on either title. Below this it isn't similar. */
const MIN_GENRE_OVERLAP = 0.5;
const MIN_SHARED_GENRES = 2;
const LANGUAGE_BONUS = 0.25;
const YEAR_BONUS = 0.25;
const RATING_BONUS = 0.25;
/** Titles this many years apart get no year bonus. */
const YEAR_SPAN = 20;

export type TasteReasonTitle = {
	tmdbId: number;
	title: string;
	posterPath: string | null;
};

export type LikedTitle = TasteReasonTitle & {
	genreIds: readonly number[];
	year: number | null;
	originalLanguage: string | null;
	rating: number;
};

type DiaryTitleRow = {
	tmdbId: number | null;
	title: string | null;
	posterPath: string | null;
	genreIds: readonly number[] | null;
	year: number | null;
	originalLanguage: string | null;
	rating: number | null;
};

/** Titles with a poster that the patron rated 7 or higher, one row each, newest log first. */
export function likedTitlesFromDiary(
	rows: readonly DiaryTitleRow[],
): LikedTitle[] {
	const seen = new Set<number>();
	return rows.flatMap((row) => {
		if (row.tmdbId == null || row.rating == null || seen.has(row.tmdbId))
			return [];
		seen.add(row.tmdbId);
		if (row.rating < LIKED_RATING || !row.title || !row.posterPath) return [];
		return [
			{
				tmdbId: row.tmdbId,
				title: row.title,
				posterPath: row.posterPath,
				genreIds: row.genreIds ?? [],
				year: row.year,
				originalLanguage: row.originalLanguage,
				rating: row.rating,
			},
		];
	});
}

type SimilarityTarget = {
	genreIds: readonly number[];
	year: number | null;
	originalLanguage?: string | null;
};

/** 0 when the titles are too far apart to call similar. */
function closeness(target: SimilarityTarget, liked: LikedTitle): number {
	const targetGenres = new Set(target.genreIds);
	const shared = liked.genreIds.filter((id) => targetGenres.has(id)).length;
	const all = new Set([...target.genreIds, ...liked.genreIds]).size;
	if (shared < MIN_SHARED_GENRES || shared / all < MIN_GENRE_OVERLAP) return 0;
	const sameLanguage =
		target.originalLanguage != null &&
		target.originalLanguage === liked.originalLanguage;
	const yearsApart =
		target.year != null && liked.year != null
			? Math.abs(target.year - liked.year)
			: YEAR_SPAN;
	return (
		shared / all +
		(sameLanguage ? LANGUAGE_BONUS : 0) +
		YEAR_BONUS * Math.max(0, 1 - yearsApart / YEAR_SPAN) +
		RATING_BONUS * (liked.rating / 100)
	);
}

/** The closest liked titles, best first. Empty when nothing is close enough. */
export function similarLikedTitles(
	target: SimilarityTarget,
	liked: readonly LikedTitle[],
): TasteReasonTitle[] {
	return liked
		.map((title) => ({ title, score: closeness(target, title) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, MAX_REASON_TITLES)
		.map(({ title: { tmdbId, title, posterPath } }) => ({
			tmdbId,
			title,
			posterPath,
		}));
}
