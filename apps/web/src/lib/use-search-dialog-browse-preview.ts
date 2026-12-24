"use client";

import { useEffect, useState } from "react";

import type { GameSearchHit } from "@/lib/game-search-hit";
import {
	fetchGamesSearch,
	fetchMoviesDiscover,
	fetchMoviesPopular,
	fetchTvDiscover,
	fetchTvPopular,
} from "@/lib/still-api-fetch";

/** Left-rail categories in the empty search dialog. */
export type SearchDialogBrowseCategory = "movies" | "tv" | "people";

/** One poster tile in the browse preview column. */
export type SearchDialogBrowsePreviewItem = {
	id: number;
	title: string;
	posterUrl: string | null;
	nsfw?: boolean;
	listingKind: "movie" | "tv" | "game";
	/** Shows use these on their wide tiles. */
	backdropUrl?: string | null;
	firstAirYear?: string | null;
};

/** Horizontal poster rail shows more than the old 2×2 browse column. */
const PREVIEW_LIMIT = 10;
const STUDIO_PREVIEW_LIMIT = 12;
/** Shows sit in two rows, so the same width holds more. */
const TV_PREVIEW_LIMIT = 16;

type TmdbSheetRow = {
	id: number;
	title?: string;
	poster_url?: string | null;
	nsfw?: boolean;
	backdrop_url?: string | null;
	first_air_date?: string | null;
};

function previewItemKey(item: SearchDialogBrowsePreviewItem): string {
	return `${item.listingKind}-${item.id}`;
}

/** TMDb rows can repeat the same title — keep first occurrence only. */
function dedupeBrowsePreviewItems(
	items: SearchDialogBrowsePreviewItem[],
	limit = PREVIEW_LIMIT,
): SearchDialogBrowsePreviewItem[] {
	const seen = new Set<string>();
	const out: SearchDialogBrowsePreviewItem[] = [];
	for (const item of items) {
		const key = previewItemKey(item);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(item);
		if (out.length >= limit) break;
	}
	return out;
}

function mapTmdbSheetRows(
	rows: TmdbSheetRow[],
	listingKind: "movie" | "tv",
	limit = PREVIEW_LIMIT,
): SearchDialogBrowsePreviewItem[] {
	return dedupeBrowsePreviewItems(
		rows.map((row) => ({
			id: row.id,
			title: row.title ?? "Untitled",
			posterUrl: row.poster_url ?? null,
			nsfw: row.nsfw === true,
			listingKind,
			backdropUrl: row.backdrop_url ?? null,
			firstAirYear: row.first_air_date?.slice(0, 4) || null,
		})),
		limit,
	);
}

/** Recent popular games — empty Games search uses the same list as the Popular chip. */
async function fetchGamesBrowsePreview(
	signal: AbortSignal,
): Promise<SearchDialogBrowsePreviewItem[]> {
	const res = await fetchGamesSearch("", {
		signal,
		limit: PREVIEW_LIMIT,
	});
	if (res.error || signal.aborted) return [];
	const payload = res.data as {
		results?: GameSearchHit[];
	} | null;
	return (payload?.results ?? []).map((row) => ({
		id: row.igdbId,
		title: row.title,
		posterUrl: row.coverUrl,
		nsfw: row.nsfw === true,
		listingKind: "game" as const,
	}));
}

async function fetchBrowsePreview(
	category: SearchDialogBrowseCategory,
	studioCompanyId: number | null,
	signal: AbortSignal,
	preferGames: boolean,
): Promise<SearchDialogBrowsePreviewItem[]> {
	if (preferGames) {
		return fetchGamesBrowsePreview(signal);
	}
	switch (category) {
		case "movies": {
			if (studioCompanyId != null) {
				const res = await fetchMoviesDiscover(1, {
					signal,
					companyId: studioCompanyId,
					sortBy: "popularity.desc",
				});
				if (res.error || signal.aborted) return [];
				const payload = res.data as { results?: TmdbSheetRow[] } | null;
				return mapTmdbSheetRows(
					payload?.results ?? [],
					"movie",
					STUDIO_PREVIEW_LIMIT,
				);
			}
			const res = await fetchMoviesPopular(1, { signal });
			if (res.error || signal.aborted) return [];
			const payload = res.data as { results?: TmdbSheetRow[] } | null;
			return mapTmdbSheetRows(payload?.results ?? [], "movie");
		}
		case "tv": {
			if (studioCompanyId != null) {
				const res = await fetchTvDiscover(1, {
					signal,
					companyId: studioCompanyId,
					sortBy: "popularity.desc",
				});
				if (res.error || signal.aborted) return [];
				const payload = res.data as { results?: TmdbSheetRow[] } | null;
				return mapTmdbSheetRows(payload?.results ?? [], "tv", TV_PREVIEW_LIMIT);
			}
			const res = await fetchTvPopular(1, { signal });
			if (res.error || signal.aborted) return [];
			const payload = res.data as { results?: TmdbSheetRow[] } | null;
			return mapTmdbSheetRows(payload?.results ?? [], "tv", TV_PREVIEW_LIMIT);
		}
		case "people":
			return [];
		default: {
			const _exhaustive: never = category;
			return _exhaustive;
		}
	}
}

/**
 * Loads suggested posters for the empty search dialog’s horizontal title rail.
 */
export function useSearchDialogBrowsePreview(
	category: SearchDialogBrowseCategory,
	studioCompanyId: number | null,
	enabled: boolean,
	/** Games tab of this same dialog — empty rail shows the local game catalogue. */
	preferGames = false,
) {
	const [items, setItems] = useState<SearchDialogBrowsePreviewItem[]>([]);
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		if (!enabled) {
			setItems([]);
			setLoading(false);
			return;
		}
		// Drop stale posters immediately so tab switches show skeletons, not the prior rail.
		setItems([]);
		setLoading(true);
		const ctrl = new AbortController();
		const companyId =
			category === "movies" || category === "tv" ? studioCompanyId : null;
		void fetchBrowsePreview(category, companyId, ctrl.signal, preferGames)
			.then((next) => {
				if (!ctrl.signal.aborted) setItems(next);
			})
			.catch(() => {
				if (!ctrl.signal.aborted) setItems([]);
			})
			.finally(() => {
				if (!ctrl.signal.aborted) setLoading(false);
			});
		return () => ctrl.abort();
	}, [category, studioCompanyId, enabled, preferGames]);

	return { items, loading };
}
