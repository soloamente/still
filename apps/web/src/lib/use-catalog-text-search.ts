"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
	fetchGamesSearch,
	fetchMoviesSearch,
	fetchTvSearch,
} from "@/lib/still-api-fetch";
import { tmdbSetupHint } from "@/lib/tmdb-config";

/** Which catalogue text search hits — films, shows, or the local games table. */
export type CatalogTextSearchListingKind = "movie" | "tv" | "game";

/** Normalized row from `/api/movies/search` or `/api/tv/search` (server maps TV `name` → `title`). */
export type CatalogTextSearchHit = {
	id: number;
	title: string;
	poster_url: string | null;
	backdrop_url?: string | null;
	release_date?: string;
	first_air_date?: string;
};

/**
 * Debounced title search for the home search dialog.
 * Films and shows use TMDb. Games use the local catalogue.
 */
export function useCatalogTextSearch(
	query: string,
	listingKind: CatalogTextSearchListingKind,
	debounceMs = 240,
) {
	const [results, setResults] = useState<CatalogTextSearchHit[]>([]);
	const [totalResults, setTotalResults] = useState(0);
	const [loading, setLoading] = useState(false);
	const [setupHint, setSetupHint] = useState<string | null>(null);
	const [hasMore, setHasMore] = useState(false);
	const nextOffsetRef = useRef(0);
	const hasMoreRef = useRef(false);
	const loadingMoreRef = useRef(false);
	const requestGenRef = useRef(0);

	const applyGamePage = useCallback(
		(
			payload: {
				results?: Array<{
					igdbId: number;
					title: string;
					coverUrl: string | null;
				}>;
				hasMore?: boolean;
				nextOffset?: number;
			} | null,
			append: boolean,
		) => {
			const rows = (payload?.results ?? []).map((row) => ({
				id: row.igdbId,
				title: row.title,
				poster_url: row.coverUrl,
			}));
			const more = payload?.hasMore === true;
			nextOffsetRef.current =
				typeof payload?.nextOffset === "number"
					? payload.nextOffset
					: rows.length;
			hasMoreRef.current = more;
			setHasMore(more);
			setSetupHint(null);
			setResults((prev) => {
				if (!append) return rows;
				const seen = new Set(prev.map((row) => row.id));
				return [...prev, ...rows.filter((row) => !seen.has(row.id))];
			});
			setTotalResults((prev) => (append ? prev + rows.length : rows.length));
		},
		[],
	);

	const loadMore = useCallback(() => {
		if (listingKind !== "game") return;
		const q = query.trim();
		if (!q || !hasMoreRef.current || loadingMoreRef.current) return;
		const generation = requestGenRef.current;
		loadingMoreRef.current = true;
		void fetchGamesSearch(q, { limit: 20, offset: nextOffsetRef.current })
			.then((res) => {
				if (generation !== requestGenRef.current || res.error) return;
				applyGamePage(
					res.data as {
						results?: Array<{
							igdbId: number;
							title: string;
							coverUrl: string | null;
						}>;
						hasMore?: boolean;
						nextOffset?: number;
					} | null,
					true,
				);
			})
			.finally(() => {
				if (generation === requestGenRef.current) {
					loadingMoreRef.current = false;
				}
			});
	}, [applyGamePage, listingKind, query]);

	useEffect(() => {
		const generation = ++requestGenRef.current;
		hasMoreRef.current = false;
		nextOffsetRef.current = 0;
		setHasMore(false);
		const q = query.trim();
		if (!q) {
			setResults([]);
			setTotalResults(0);
			setSetupHint(null);
			setLoading(false);
			return;
		}
		setLoading(true);
		const ctrl = new AbortController();
		const timer = setTimeout(async () => {
			try {
				if (listingKind === "game") {
					const res = await fetchGamesSearch(q, {
						signal: ctrl.signal,
						limit: 20,
					});
					if (ctrl.signal.aborted) return;
					if (res.error) {
						setResults([]);
						setTotalResults(0);
						setSetupHint(null);
						return;
					}
					const payload = res.data as {
						results?: Array<{
							igdbId: number;
							title: string;
							coverUrl: string | null;
						}>;
						hasMore?: boolean;
						nextOffset?: number;
					} | null;
					if (generation !== requestGenRef.current) return;
					applyGamePage(payload, false);
					return;
				}
				const res =
					listingKind === "tv"
						? await fetchTvSearch(q, { signal: ctrl.signal })
						: await fetchMoviesSearch(q, { signal: ctrl.signal });
				if (ctrl.signal.aborted) return;
				if (res.error) {
					setResults([]);
					setTotalResults(0);
					setSetupHint(null);
					return;
				}
				const data = res.data as {
					results?: CatalogTextSearchHit[];
					total_results?: number;
				} | null;
				setSetupHint(tmdbSetupHint(data));
				const rows = (data?.results ?? []) as CatalogTextSearchHit[];
				setResults(rows);
				setHasMore(false);
				hasMoreRef.current = false;
				setTotalResults(
					typeof data?.total_results === "number"
						? data.total_results
						: rows.length,
				);
			} catch {
				if (!ctrl.signal.aborted) {
					setResults([]);
					setTotalResults(0);
					setSetupHint(null);
				}
			} finally {
				if (!ctrl.signal.aborted) {
					setLoading(false);
				}
			}
		}, debounceMs);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	}, [applyGamePage, query, listingKind, debounceMs]);

	return { results, totalResults, loading, setupHint, hasMore, loadMore };
}
