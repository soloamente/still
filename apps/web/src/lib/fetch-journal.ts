import "server-only";

import { env } from "@still/env/web";
import { cacheLife, cacheTag } from "next/cache";

export type JournalListItem = {
	id: string;
	slug: string;
	title: string;
	dek: string | null;
	heroImageUrl: string | null;
	publishedAt: string | null;
	tags: string[];
};

export type JournalAuthor = {
	name: string | null;
	handle: string | null;
	image: string | null;
};

export type JournalPostDetail = JournalListItem & {
	body: string;
	authorUserId: string;
	status: string;
	createdAt: string;
	updatedAt: string;
	author: JournalAuthor | null;
};

export type JournalListResponse = {
	items: JournalListItem[];
	page: number;
	limit: number;
	nextPage: number | null;
};

export type JournalSitemapEntry = {
	slug: string;
	updatedAt: string;
};

function journalApiUrl(path: string, params?: Record<string, string>) {
	const url = new URL(path, env.NEXT_PUBLIC_SERVER_URL);
	if (params) {
		for (const [key, value] of Object.entries(params)) {
			url.searchParams.set(key, value);
		}
	}
	return url;
}

/** `cacheTag` on every journal read — a staff publish can `revalidateTag` it. */
export const JOURNAL_CACHE_TAG = "journal";

/** Journal reads are public (no cookies) — safe to share across patrons. */
const JOURNAL_CACHE_LIFE = { stale: 300, revalidate: 300, expire: 86_400 };

/**
 * Cached GET that **throws** on failure so errors are never stored in the
 * cache; callers below catch and fall back.
 */
async function cachedJournalJson<T>(
	href: string,
	tags: string[],
	lifeSeconds: number,
): Promise<T | null> {
	"use cache";
	cacheLife({ ...JOURNAL_CACHE_LIFE, revalidate: lifeSeconds });
	cacheTag(JOURNAL_CACHE_TAG, ...tags);
	const res = await fetch(href);
	// Missing / draft article is a real answer — cache it like a hit.
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`journal ${res.status}`);
	return (await res.json()) as T;
}

/** Published journal index for `/journal` and sitemap helpers. */
export async function fetchJournalPosts(options?: {
	page?: number;
	limit?: number;
	revalidate?: number;
}): Promise<JournalListResponse | null> {
	const url = journalApiUrl("/api/journal", {
		...(options?.page != null ? { page: String(options.page) } : {}),
		...(options?.limit != null ? { limit: String(options.limit) } : {}),
	});

	try {
		return await cachedJournalJson<JournalListResponse>(
			url.href,
			[],
			options?.revalidate ?? 300,
		);
	} catch {
		return null;
	}
}

/** Single published article by slug — 404 when missing or draft. */
export async function fetchJournalPostBySlug(
	slug: string,
): Promise<JournalPostDetail | null> {
	const url = journalApiUrl(`/api/journal/${encodeURIComponent(slug)}`);

	try {
		return await cachedJournalJson<JournalPostDetail>(
			url.href,
			[`${JOURNAL_CACHE_TAG}:${slug}`],
			300,
		);
	} catch {
		return null;
	}
}

/** Slugs + timestamps for SEO sitemap generation. */
export async function fetchJournalSitemapEntries(): Promise<
	JournalSitemapEntry[]
> {
	const url = journalApiUrl("/api/journal/sitemap", { limit: "500" });

	try {
		const payload = await cachedJournalJson<{
			entries?: JournalSitemapEntry[];
		}>(url.href, [], 3600);
		return payload?.entries ?? [];
	} catch {
		return [];
	}
}
