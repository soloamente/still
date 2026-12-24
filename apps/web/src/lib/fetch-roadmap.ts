import { env } from "@still/env/web";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";

import type { Roadmap } from "@/lib/roadmap";

const ROADMAP_CACHE_TAG = "roadmap";

/** Throws on failure, so an error is never kept in the cache. */
async function cachedRoadmap(href: string): Promise<Roadmap> {
	"use cache";
	cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
	cacheTag(ROADMAP_CACHE_TAG);
	const res = await fetch(href);
	if (!res.ok) throw new Error(`roadmap ${res.status}`);
	return (await res.json()) as Roadmap;
}

/** The public roadmap, at most a minute old; null when it can't be read. */
export async function fetchRoadmap(): Promise<Roadmap | null> {
	// Read when someone visits, never while building: a web build can finish before
	// the API it ships with is live, and a failed cached read stops the whole build.
	await connection();
	try {
		return await cachedRoadmap(
			new URL("/api/roadmap", env.NEXT_PUBLIC_SERVER_URL).href,
		);
	} catch (error) {
		console.error("[roadmap] fetch failed", error);
		return null;
	}
}
