import { db, movie, profile, tv } from "@still/db";
import { eq, inArray, sql } from "drizzle-orm";

import type { TasteMatchMovie } from "./taste-matched-discovery";
import {
	PROFILE_PREF_CATALOG_TMDB_WATCH_REGION,
	primaryFlatrateProvider,
	readCatalogWatchRegionPrefOrNull,
	type TmdbWatchProviderRow,
} from "./watchlist-streaming-alerts";

/** Subscription service a suggestion is on, in the patron's watch region. */
export type TasteStreamingProvider = {
	providerName: string;
	logoPath: string | null;
};

/** Cards shown in the `/home` row. Titles past it are never looked up. */
const PROVIDER_TITLE_LIMIT = 12;

type ProviderRow = {
	tmdbId: number;
	region: string | null;
	flatrate: TmdbWatchProviderRow[] | null;
};

/** No chosen region means no service: never guess a country. */
export function streamingProvidersByTitle(
	rows: readonly ProviderRow[],
): Map<number, TasteStreamingProvider> {
	const byTitle = new Map<number, TasteStreamingProvider>();
	for (const row of rows) {
		const region = readCatalogWatchRegionPrefOrNull({
			[PROFILE_PREF_CATALOG_TMDB_WATCH_REGION]: row.region,
		});
		if (!region || !Array.isArray(row.flatrate)) continue;
		const provider = primaryFlatrateProvider(
			{
				"watch/providers": {
					results: { [region]: { flatrate: row.flatrate } },
				},
			},
			region,
		);
		if (provider) byTitle.set(row.tmdbId, provider);
	}
	return byTitle;
}

export function withStreamingProviders(
	movies: readonly TasteMatchMovie[],
	providers: ReadonlyMap<number, TasteStreamingProvider>,
): TasteMatchMovie[] {
	return movies.map((entry) => {
		const streamingProvider = providers.get(entry.tmdbId);
		return streamingProvider ? { ...entry, streamingProvider } : entry;
	});
}

/**
 * One query: the region comes from the profile row, and only that country's
 * subscription list leaves Neon (never the whole `tmdb_json`). The service is
 * extra detail on a card, so a failure is logged and the cards go without it.
 */
export async function fetchTasteStreamingProviders(
	userId: string,
	tmdbIds: readonly number[],
	media: "movie" | "tv",
): Promise<Map<number, TasteStreamingProvider>> {
	const ids = tmdbIds.slice(0, PROVIDER_TITLE_LIMIT);
	if (ids.length === 0) return new Map();
	const table = media === "tv" ? tv : movie;
	const region = sql<
		string | null
	>`upper(trim(${profile.preferences} ->> ${PROFILE_PREF_CATALOG_TMDB_WATCH_REGION}::text))`;
	try {
		const rows = await db
			.select({
				tmdbId: table.tmdbId,
				region,
				flatrate: sql<
					TmdbWatchProviderRow[] | null
				>`${table.tmdbJson} -> 'watch/providers' -> 'results' -> ${region} -> 'flatrate'`,
			})
			.from(table)
			.innerJoin(profile, eq(profile.userId, userId))
			.where(inArray(table.tmdbId, ids));
		return streamingProvidersByTitle(rows);
	} catch (error) {
		console.error("[taste] streaming providers failed", error);
		return new Map();
	}
}
