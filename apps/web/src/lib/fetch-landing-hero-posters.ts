import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { resolveApiRewriteOrigin } from "@/lib/next-handled-api-paths";

export type LandingPopularRow = {
	poster_url?: string | null;
	title?: string | null;
};

/**
 * Popular films for the `/` hero — anonymous (cookie-less) and identical for
 * every visitor, so it is shared via `"use cache"`. Throws on failure so an
 * API outage is never cached; `fetchLandingPopularRows` falls back to `[]`.
 */
async function cachedLandingPopularRows(): Promise<LandingPopularRow[]> {
	"use cache";
	cacheLife("hours");
	cacheTag("landing:popular");
	const res = await fetch(
		new URL("/api/movies/popular", resolveApiRewriteOrigin()),
	);
	if (!res.ok) throw new Error(`landing popular ${res.status}`);
	const data = (await res.json()) as { results?: LandingPopularRow[] } | null;
	return data?.results ?? [];
}

export async function fetchLandingPopularRows(): Promise<LandingPopularRow[]> {
	try {
		return await cachedLandingPopularRows();
	} catch {
		return [];
	}
}
