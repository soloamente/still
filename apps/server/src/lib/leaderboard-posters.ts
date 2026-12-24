import { db, log, movie, review, tv } from "@still/db";
import { and, eq, inArray, isNotNull, lte, type SQL, sql } from "drizzle-orm";

/** Posters shown beside each patron on a Community rank board. */
export const LEADERBOARD_POSTERS_PER_PATRON = 5;

export type PatronPosterRow = { userId: string; posterPath: string | null };

/** Rows arrive newest first per patron; keeps that order in each bucket. */
export function groupPosterPathsByPatron(
	rows: readonly PatronPosterRow[],
): Map<string, string[]> {
	const grouped = new Map<string, string[]>();
	for (const { userId, posterPath } of rows) {
		if (!posterPath) continue;
		grouped.set(userId, [...(grouped.get(userId) ?? []), posterPath]);
	}
	return grouped;
}

/**
 * Newest distinct titles behind each patron's count. `where` must be the board's
 * own log filter, so a poster never shows a log the count leaves out.
 */
export async function fetchLogPostersByPatron(opts: {
	userIds: string[];
	media: "movie" | "tv";
	where: SQL | undefined;
}): Promise<Map<string, string[]>> {
	if (opts.userIds.length === 0) return new Map();
	const title = opts.media === "movie" ? movie : tv;
	const logTitleId = opts.media === "movie" ? log.movieId : log.tvId;

	const titles = db
		.select({
			userId: log.userId,
			posterPath: title.posterPath,
			position:
				sql<number>`row_number() over (partition by ${log.userId} order by max(${log.watchedAt}) desc)`.as(
					"position",
				),
		})
		.from(log)
		.innerJoin(title, eq(logTitleId, title.tmdbId))
		.where(
			and(
				inArray(log.userId, opts.userIds),
				isNotNull(title.posterPath),
				opts.where,
			),
		)
		.groupBy(log.userId, title.tmdbId, title.posterPath)
		.as("titles");

	const rows = await db
		.select({ userId: titles.userId, posterPath: titles.posterPath })
		.from(titles)
		.where(lte(titles.position, LEADERBOARD_POSTERS_PER_PATRON))
		.orderBy(titles.userId, titles.position);
	return groupPosterPathsByPatron(rows);
}

/** Newest distinct films each patron reviewed, for the Reviews board. */
export async function fetchReviewPostersByPatron(opts: {
	userIds: string[];
	where: SQL | undefined;
}): Promise<Map<string, string[]>> {
	if (opts.userIds.length === 0) return new Map();

	const titles = db
		.select({
			userId: review.userId,
			posterPath: movie.posterPath,
			position:
				sql<number>`row_number() over (partition by ${review.userId} order by max(${review.publishedAt}) desc)`.as(
					"position",
				),
		})
		.from(review)
		.innerJoin(movie, eq(review.movieId, movie.tmdbId))
		.where(
			and(
				inArray(review.userId, opts.userIds),
				isNotNull(movie.posterPath),
				opts.where,
			),
		)
		.groupBy(review.userId, movie.tmdbId, movie.posterPath)
		.as("titles");

	const rows = await db
		.select({ userId: titles.userId, posterPath: titles.posterPath })
		.from(titles)
		.where(lte(titles.position, LEADERBOARD_POSTERS_PER_PATRON))
		.orderBy(titles.userId, titles.position);
	return groupPosterPathsByPatron(rows);
}
