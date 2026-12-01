import "server-only";

import { env } from "@still/env/web";
import { cacheLife } from "next/cache";

export type SitemapListEntry = {
	id: string;
	updatedAt: string;
};

/** Public, cookie-less read — hourly shared cache; throws so failures are not cached. */
async function cachedSitemapEntries(href: string): Promise<SitemapListEntry[]> {
	"use cache";
	cacheLife("hours");
	const res = await fetch(href);
	if (!res.ok) throw new Error(`lists sitemap ${res.status}`);
	const payload = (await res.json()) as { entries?: SitemapListEntry[] };
	return payload.entries ?? [];
}

/** Public lists eligible for SEO indexing (`GET /api/lists/sitemap`). */
export async function fetchSitemapLists(): Promise<SitemapListEntry[]> {
	const url = new URL("/api/lists/sitemap", env.NEXT_PUBLIC_SERVER_URL);
	url.searchParams.set("limit", "2000");

	try {
		return await cachedSitemapEntries(url.href);
	} catch {
		// `next build` prerenders sitemap without a live API — static routes still ship.
		return [];
	}
}
