"use client";

import { useEffect, useState } from "react";
import type { ProfileSearchHit } from "@/lib/profile-search-query";
import { normalizeProfileSearchQuery } from "@/lib/profile-search-query";
import { fetchProfileSearch } from "@/lib/still-api-fetch";

type SettledProfileSearch = { query: string; hits: ProfileSearchHit[] };

const NOTHING_SEARCHED: SettledProfileSearch = { query: "", hits: [] };

/**
 * Debounced patron profile typeahead for the catalog search dialog.
 * `loading` is derived from the last answered query, so there is never a render
 * where a new query looks settled with the previous answer.
 */
export function useProfileSearch(query: string, enabled: boolean) {
	const [settled, setSettled] =
		useState<SettledProfileSearch>(NOTHING_SEARCHED);
	const normalized = enabled ? normalizeProfileSearchQuery(query) : "";

	useEffect(() => {
		if (!normalized) {
			setSettled(NOTHING_SEARCHED);
			return;
		}

		const ctrl = new AbortController();
		const timer = setTimeout(async () => {
			let hits: ProfileSearchHit[] = [];
			try {
				const res = await fetchProfileSearch(normalized, {
					signal: ctrl.signal,
				});
				if (Array.isArray(res.data)) hits = res.data as ProfileSearchHit[];
			} catch {
				// Aborted or offline — an unanswered lookup shows no patrons.
			}
			if (!ctrl.signal.aborted) setSettled({ query: normalized, hits });
		}, 220);

		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	}, [normalized]);

	return {
		hits: normalized ? settled.hits : NOTHING_SEARCHED.hits,
		loading: normalized !== "" && settled.query !== normalized,
	};
}
