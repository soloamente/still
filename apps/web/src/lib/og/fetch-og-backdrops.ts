import { env } from "@still/env/web";
import { cacheLife, cacheTag } from "next/cache";

type ListingRow = {
	backdrop_url?: string | null;
	poster_url?: string | null;
};

/**
 * Anonymous (cookie-less) API read for share previews. OG images are the same
 * for every viewer and crawlers carry no session, so these are shared across
 * patrons via `"use cache"`. Anonymous also means the default catalogue
 * language and adult titles stay blocked (no backdrop → branded card).
 * Throws on failure so errors are never cached.
 */
async function cachedPublicApiJson<T>(path: string, tag: string): Promise<T> {
	"use cache";
	cacheLife("hours");
	cacheTag("og", tag);
	const res = await fetch(new URL(path, env.NEXT_PUBLIC_SERVER_URL));
	if (!res.ok) throw new Error(`og fetch ${path} ${res.status}`);
	return (await res.json()) as T;
}

/** First popular film with usable backdrop (home / landing OG). */
export async function fetchOgHomeBackdropUrl(): Promise<string | null> {
	try {
		const data = await cachedPublicApiJson<{ results?: ListingRow[] } | null>(
			"/api/movies/popular",
			"og:home",
		);
		for (const row of data?.results ?? []) {
			const url = row.backdrop_url ?? row.poster_url;
			if (url) return url;
		}
	} catch {
		// Fall through to branded default OG card.
	}
	return null;
}

/** Movie detail backdrop for title OG (poster when no backdrop). */
export async function fetchOgMovieBackdropUrl(
	id: string,
): Promise<string | null> {
	try {
		const data = await cachedPublicApiJson<ListingRow | null>(
			`/api/movies/${encodeURIComponent(id)}`,
			`og:movie:${id}`,
		);
		return data?.backdrop_url ?? data?.poster_url ?? null;
	} catch {
		return null;
	}
}

/** TV detail backdrop for title OG (poster when no backdrop). */
export async function fetchOgTvBackdropUrl(id: string): Promise<string | null> {
	try {
		const data = await cachedPublicApiJson<ListingRow | null>(
			`/api/tv/${encodeURIComponent(id)}`,
			`og:tv:${id}`,
		);
		return data?.backdrop_url ?? data?.poster_url ?? null;
	} catch {
		return null;
	}
}
