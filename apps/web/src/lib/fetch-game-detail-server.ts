import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Sent instead of the game to anyone who may not see adult titles. */
type AdultBlockedGame = { adultBlocked: true; igdbId: number };

/**
 * React-cached GET /api/games/:id — runs at most once per RSC render, so
 * `generateMetadata` and the page share one request (same as film detail).
 * Per patron (viewer log, wishlist), so never `"use cache"`.
 */
export const fetchGameDetailServer = cache(
	async (
		igdbId: number,
	): Promise<GameDetailPayload | AdultBlockedGame | null> => {
		const jar = await cookies();
		const res = await fetch(`${stillApiOrigin()}/api/games/${igdbId}`, {
			headers: { cookie: jar.toString() },
			cache: "no-store",
		});
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`game detail ${res.status}`);
		return (await res.json()) as GameDetailPayload | AdultBlockedGame;
	},
);

/** Public lists holding the game (Community tab). Empty on any failure. */
export const fetchGamePublicListsServer = cache(
	async (igdbId: number): Promise<MovieListForPageTab[]> => {
		try {
			const jar = await cookies();
			const res = await fetch(`${stillApiOrigin()}/api/games/${igdbId}/lists`, {
				headers: { cookie: jar.toString() },
				cache: "no-store",
			});
			return res.ok ? ((await res.json()) as MovieListForPageTab[]) : [];
		} catch (error: unknown) {
			console.error("[games] public lists fetch failed", error);
			return [];
		}
	},
);
