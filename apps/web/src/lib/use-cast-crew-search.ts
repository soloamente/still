"use client";

import { useEffect, useState } from "react";

import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";
import { fetchPeopleSearch } from "@/lib/still-api-fetch";
import { tmdbSetupHint } from "@/lib/tmdb-config";

/** Debounced TMDb person (cast & crew) typeahead for the catalog search dialog. */
export function useCastCrewSearch(
	query: string,
	enabled: boolean,
	debounceMs = 240,
) {
	const [results, setResults] = useState<CastCrewSearchHit[]>([]);
	const [totalResults, setTotalResults] = useState(0);
	/** Query the current results answer — `loading` is derived from it, so a new
	 * query never renders as settled with nothing found. */
	const [settledQuery, setSettledQuery] = useState("");
	const [setupHint, setSetupHint] = useState<string | null>(null);

	const q = enabled ? query.trim() : "";

	useEffect(() => {
		if (!q) {
			setResults([]);
			setTotalResults(0);
			setSetupHint(null);
			setSettledQuery("");
			return;
		}
		const ctrl = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const res = await fetchPeopleSearch(q, { signal: ctrl.signal });
				if (ctrl.signal.aborted) return;
				if (res.error) {
					setResults([]);
					setTotalResults(0);
					setSetupHint(null);
					return;
				}
				const data = res.data as {
					results?: CastCrewSearchHit[];
					total_results?: number;
				} | null;
				setSetupHint(tmdbSetupHint(data));
				const rows = (data?.results ?? []) as CastCrewSearchHit[];
				setResults(rows);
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
				if (!ctrl.signal.aborted) setSettledQuery(q);
			}
		}, debounceMs);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	}, [q, debounceMs]);

	return {
		results,
		totalResults,
		loading: q !== "" && settledQuery !== q,
		setupHint,
	};
}
