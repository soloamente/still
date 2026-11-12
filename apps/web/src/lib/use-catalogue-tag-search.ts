"use client";

import { useEffect, useMemo, useState } from "react";

import { planCatalogueTagSearch } from "@/lib/catalogue-tag-search-plan";
import { type ListBoardRow, toListBoardRow } from "@/lib/list-board-row";
import {
	deriveCatalogueFilterBundle,
	type SearchTag,
} from "@/lib/search-query-tags";
import {
	fetchGamesSearch,
	fetchListsSearch,
	fetchMoviesDiscover,
	fetchMoviesSearch,
	fetchTvDiscover,
	fetchTvSearch,
} from "@/lib/still-api-fetch";
import { tmdbSetupHint } from "@/lib/tmdb-config";
import type {
	CatalogTextSearchHit,
	CatalogTextSearchListingKind,
} from "@/lib/use-catalog-text-search";

type TmdbSheetRow = {
	id: number;
	title?: string;
	poster_url?: string | null;
	release_date?: string;
	first_air_date?: string;
};

function mapCatalogueRows(rows: TmdbSheetRow[]): CatalogTextSearchHit[] {
	return rows.map((row) => ({
		id: row.id,
		title: row.title ?? "Untitled",
		poster_url: row.poster_url ?? null,
		release_date: row.release_date,
		first_air_date: row.first_air_date,
	}));
}

/**
 * Debounced catalogue + list search for the home dialog when filter tags are committed —
 * studios, genres, curated shortcuts, media kind, or lists mode.
 */
export function useCatalogueTagSearch(
	tags: SearchTag[],
	freeText: string,
	enabled: boolean,
	listingKindOverride: CatalogTextSearchListingKind,
	debounceMs = 240,
) {
	const [catalogueResults, setCatalogueResults] = useState<
		CatalogTextSearchHit[]
	>([]);
	const [catalogueTotalResults, setCatalogueTotalResults] = useState(0);
	const [listResults, setListResults] = useState<ListBoardRow[]>([]);
	const [loading, setLoading] = useState(false);
	const [setupHint, setSetupHint] = useState<string | null>(null);
	const [needsSignIn, setNeedsSignIn] = useState(false);

	const active = enabled && tags.length > 0;
	const bundle = useMemo(
		() => deriveCatalogueFilterBundle(tags, listingKindOverride),
		[tags, listingKindOverride],
	);
	const {
		studioId,
		streamingProviderId,
		listingKind,
		resultMode,
		genreIds,
		keywordIds,
	} = bundle;
	const q = freeText.trim();
	// Stable primitives for effect deps — bundle arrays are new references each render.
	const genreIdsKey = genreIds.join(",");
	const keywordIdsKey = keywordIds.join(",");

	useEffect(() => {
		if (!active) {
			setCatalogueResults([]);
			setCatalogueTotalResults(0);
			setListResults([]);
			setSetupHint(null);
			setNeedsSignIn(false);
			setLoading(false);
			return;
		}

		setLoading(true);
		const ctrl = new AbortController();

		const timer = setTimeout(async () => {
			try {
				if (resultMode === "lists") {
					const res = await fetchListsSearch(q, { signal: ctrl.signal });
					if (ctrl.signal.aborted) return;
					if (res.response.status === 401) {
						setListResults([]);
						setCatalogueResults([]);
						setCatalogueTotalResults(0);
						setNeedsSignIn(true);
						setSetupHint(null);
						return;
					}
					setNeedsSignIn(false);
					if (res.error) {
						setListResults([]);
						return;
					}
					const rows = Array.isArray(res.data)
						? res.data.map((row) => toListBoardRow(row))
						: [];
					setListResults(rows);
					setCatalogueResults([]);
					setCatalogueTotalResults(0);
					setSetupHint(null);
					return;
				}

				setNeedsSignIn(false);
				setListResults([]);

				if (listingKind === "game") {
					const res = await fetchGamesSearch(q, { signal: ctrl.signal });
					if (ctrl.signal.aborted) return;
					if (res.error) {
						setCatalogueResults([]);
						setCatalogueTotalResults(0);
						setSetupHint(null);
						return;
					}
					const payload = res.data as {
						results?: Array<{
							igdbId: number;
							title: string;
							coverUrl: string | null;
						}>;
					} | null;
					const rows = (payload?.results ?? []).map((row) => ({
						id: row.igdbId,
						title: row.title,
						poster_url: row.coverUrl,
					}));
					setSetupHint(null);
					setCatalogueResults(rows);
					setCatalogueTotalResults(rows.length);
					return;
				}

				const plan = planCatalogueTagSearch({
					q,
					listingKind,
					studioId,
					streamingProviderId,
					genreIds,
					keywordIds,
				});

				if (plan.mode === "discover") {
					const discoverOpts = {
						signal: ctrl.signal,
						...plan.opts,
					};
					const res =
						plan.listingKind === "tv"
							? await fetchTvDiscover(1, discoverOpts)
							: await fetchMoviesDiscover(1, discoverOpts);
					if (ctrl.signal.aborted) return;
					const payload = res.data as {
						results?: TmdbSheetRow[];
						total_results?: number;
					} | null;
					setSetupHint(tmdbSetupHint(payload));
					const rows = mapCatalogueRows(payload?.results ?? []);
					setCatalogueResults(rows);
					setCatalogueTotalResults(
						typeof payload?.total_results === "number"
							? payload.total_results
							: rows.length,
					);
					return;
				}

				if (plan.mode === "none") {
					setCatalogueResults([]);
					setCatalogueTotalResults(0);
					setSetupHint(null);
					return;
				}

				const res =
					plan.listingKind === "tv"
						? await fetchTvSearch(plan.q, {
								signal: ctrl.signal,
								companyId: plan.companyId,
							})
						: await fetchMoviesSearch(plan.q, {
								signal: ctrl.signal,
								companyId: plan.companyId,
							});

				if (ctrl.signal.aborted) return;
				if (res.error) {
					setCatalogueResults([]);
					setCatalogueTotalResults(0);
					setSetupHint(null);
					return;
				}

				const payload = res.data as {
					results?: TmdbSheetRow[];
					total_results?: number;
				} | null;
				setSetupHint(tmdbSetupHint(payload));
				const rows = mapCatalogueRows(payload?.results ?? []);
				setCatalogueResults(rows);
				setCatalogueTotalResults(
					typeof payload?.total_results === "number"
						? payload.total_results
						: rows.length,
				);
			} catch {
				if (!ctrl.signal.aborted) {
					setCatalogueResults([]);
					setCatalogueTotalResults(0);
					setListResults([]);
					setSetupHint(null);
				}
			} finally {
				if (!ctrl.signal.aborted) setLoading(false);
			}
		}, debounceMs);

		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	}, [
		active,
		q,
		studioId,
		streamingProviderId,
		listingKind,
		listingKindOverride,
		resultMode,
		genreIdsKey,
		keywordIdsKey,
		debounceMs,
	]);

	return {
		active,
		resultMode,
		catalogueResults,
		catalogueTotalResults,
		listResults,
		loading,
		setupHint,
		needsSignIn,
	};
}
