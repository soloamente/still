import { db, movie, tv } from "@still/db";
import { and, eq, inArray } from "drizzle-orm";

import {
	discoverQueryIncludesAnimeKeyword,
	warmTvAdultClassificationBatch,
} from "./adult-anime-classification";
import {
	filterOutAdultRows,
	isMovieAdult,
	isTvAdultFromRow,
} from "./adult-content-policy";
import { readAdultKeywordTitleIds } from "./adult-keyword-titles";
import { isNsfwTmdbSummary, markNsfwRows } from "./nsfw-artwork";
import { traceTiming } from "./trace-timing";

type TmdbCatalogueRow = {
	id: number;
	adult?: boolean | null;
	softcore?: boolean | null;
};

/** Ids on this page that our own tables or TMDb's keywords mark adult. */
async function readKnownAdultIds(
	kind: "movie" | "tv",
	ids: number[],
): Promise<Set<number>> {
	if (ids.length === 0) return new Set();
	const table = kind === "movie" ? movie : tv;
	const [rows, keywordIds] = await Promise.all([
		traceTiming("db", "readKnownAdultIds", () =>
			db
				.select({ tmdbId: table.tmdbId })
				.from(table)
				.where(and(inArray(table.tmdbId, ids), eq(table.adult, true))),
		),
		readAdultKeywordTitleIds(kind),
	]);
	return new Set([
		...rows.map((row) => row.tmdbId),
		...ids.filter((id) => keywordIds.has(id)),
	]);
}

/**
 * Post-filter movie catalogue rows using TMDb summary + cached DB adult flags.
 * Rows that stay carry `nsfw`, so the web app can blur their artwork.
 */
export async function filterMovieCatalogueResults<T extends TmdbCatalogueRow>(
	rows: T[],
	showAdultContent: boolean,
): Promise<(T & { nsfw: boolean })[]> {
	if (showAdultContent) {
		const ids = rows.map((row) => row.id);
		return markNsfwRows(rows, await readKnownAdultIds("movie", ids));
	}
	const keywordIds = await readAdultKeywordTitleIds("movie");
	const withoutTmdbAdult = filterOutAdultRows(
		rows,
		false,
		(row) => isNsfwTmdbSummary(row) || keywordIds.has(row.id),
	);
	if (withoutTmdbAdult.length === 0) return [];

	const ids = withoutTmdbAdult.map((row) => row.id);
	const cached = await traceTiming("db", "filterMovieCatalogueResults", () =>
		db
			.select({ tmdbId: movie.tmdbId, adult: movie.adult })
			.from(movie)
			.where(inArray(movie.tmdbId, ids)),
	);
	const adultIds = new Set(
		cached.filter((row) => isMovieAdult(row)).map((row) => row.tmdbId),
	);
	return markNsfwRows(withoutTmdbAdult.filter((row) => !adultIds.has(row.id)));
}

/** Post-filter and `nsfw`-mark TV catalogue rows; optionally warm MAL adult cache for anime discover. */
export async function filterTvCatalogueResults<T extends TmdbCatalogueRow>(
	rows: T[],
	showAdultContent: boolean,
	opts?: { keywordIds?: number[] },
): Promise<(T & { nsfw: boolean })[]> {
	if (showAdultContent) {
		const ids = rows.map((row) => row.id);
		return markNsfwRows(rows, await readKnownAdultIds("tv", ids));
	}
	const keywordIds = await readAdultKeywordTitleIds("tv");
	const working = filterOutAdultRows(
		rows,
		false,
		(row) => isNsfwTmdbSummary(row) || keywordIds.has(row.id),
	);
	if (working.length === 0) return [];

	const shouldWarmMal = discoverQueryIncludesAnimeKeyword(opts?.keywordIds);
	if (shouldWarmMal) {
		await warmTvAdultClassificationBatch(working.slice(0, 20).map((r) => r.id));
	}

	const ids = working.map((row) => row.id);
	const cached = await db.select().from(tv).where(inArray(tv.tmdbId, ids));
	const adultIds = new Set(
		cached.filter((row) => isTvAdultFromRow(row)).map((row) => row.tmdbId),
	);
	return markNsfwRows(working.filter((row) => !adultIds.has(row.id)));
}
