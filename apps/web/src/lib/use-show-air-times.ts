"use client";

import { useEffect, useMemo, useState } from "react";

import type { ShowAirTime } from "@/lib/show-air-line";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Results change while someone types; ask once they settle. */
const SETTLE_MS = 250;
const PAGE_SIZE = 20;

/** Kept while the page is open, so going back to a search asks for nothing. */
const known = new Map<number, ShowAirTime>();

async function fetchAirTimes(
	ids: readonly number[],
	signal: AbortSignal,
): Promise<void> {
	const url = new URL("/api/tv/air-times", stillApiOrigin());
	url.searchParams.set("ids", ids.join(","));
	const response = await fetch(url, { credentials: "include", signal });
	if (!response.ok) throw new Error(`Air times ${response.status}`);
	const body = (await response.json()) as {
		airTimes: Record<string, ShowAirTime>;
	};
	for (const [id, airTime] of Object.entries(body.airTimes)) {
		known.set(Number(id), airTime);
	}
}

/**
 * Air times for the shows on screen. `undefined` means still loading, `null`
 * means there is nothing to show for it.
 */
export function useShowAirTimes(
	ids: readonly number[],
): (id: number) => ShowAirTime | null | undefined {
	const idsKey = ids.join(",");
	const [settledKey, setSettledKey] = useState<string | null>(null);

	useEffect(() => {
		const missing = idsKey
			.split(",")
			.filter(Boolean)
			.map(Number)
			.filter((id) => !known.has(id));
		if (missing.length === 0) {
			setSettledKey(idsKey);
			return;
		}
		const ctrl = new AbortController();
		const timer = window.setTimeout(async () => {
			const pages = Array.from(
				{ length: Math.ceil(missing.length / PAGE_SIZE) },
				(_, page) => missing.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
			);
			const results = await Promise.allSettled(
				pages.map((page) => fetchAirTimes(page, ctrl.signal)),
			);
			if (ctrl.signal.aborted) return;
			for (const result of results) {
				if (result.status === "rejected") {
					console.warn("Couldn't load air times:", result.reason);
				}
			}
			setSettledKey(idsKey);
		}, SETTLE_MS);
		return () => {
			window.clearTimeout(timer);
			ctrl.abort();
		};
	}, [idsKey]);

	return useMemo(() => {
		const isSettled = settledKey === idsKey;
		return (id) => known.get(id) ?? (isSettled ? null : undefined);
	}, [idsKey, settledKey]);
}
