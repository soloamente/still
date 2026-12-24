"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameViewerLog } from "@/components/games/game-quick-log-sheet";
import type { GameMedia } from "@/lib/game-media-credits-client";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Mirrors `GameForYouPick` in `apps/server/src/lib/game-for-you-load.ts`. */
export type GameForYouPick = {
	igdbId: number;
	title: string;
	year: number | null;
	summary: string | null;
	genres: string[];
	coverUrl: string | null;
	backdropUrl: string | null;
	/** Steam app id; the hero plays Steam video for it and falls back to `backdropUrl`. */
	steamAppId: number | null;
	because: string;
	/** The patron's own games it is similar to, best liked first. Three at most. */
	becauseOf: GameForYouReason[];
};

export type GameForYouReason = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
};

/** Mirrors `GamePlayingEntry` in `apps/server/src/lib/game-for-you-load.ts`. */
export type GamePlayingEntry = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
	/** Landscape art without a logo on it. */
	backdropUrl: string | null;
	logoUrl: string | null;
	hours: number | null;
	platform: string | null;
	platforms: string[];
	/** Prefills the log sheet. */
	log: GameViewerLog;
	updatedAt: string;
};

export type LoadState<T> =
	| { status: "loading" }
	| { status: "ready"; data: T }
	| { status: "error" };

function useSignedInResource<T>(
	path: string,
	enabled: boolean,
	pick: (json: unknown) => T,
): { state: LoadState<T>; reload: () => void } {
	const [state, setState] = useState<LoadState<T>>({ status: "loading" });
	const [run, setRun] = useState(0);
	const loadedRun = useRef(0);
	const reload = useCallback(() => setRun((n) => n + 1), []);
	useEffect(() => {
		if (!enabled) return;
		const controller = new AbortController();
		// A reload keeps what is on screen until the new answer is here.
		const isReload = loadedRun.current !== run;
		loadedRun.current = run;
		if (!isReload) setState({ status: "loading" });
		fetch(`${stillApiOrigin()}${path}`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) {
					if (!isReload) setState({ status: "error" });
					return;
				}
				setState({ status: "ready", data: pick(await res.json()) });
			})
			.catch((error: unknown) => {
				// Leaving the page aborts the request; that is not an error.
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				if (!isReload) setState({ status: "error" });
			});
		return () => controller.abort();
	}, [path, enabled, pick, run]);
	return { state, reload };
}

const pickForYou = (json: unknown): GameForYouPick[] =>
	(json as { picks?: GameForYouPick[] } | null)?.picks ?? [];
const pickPlaying = (json: unknown): GamePlayingEntry[] =>
	(json as { games?: GamePlayingEntry[] } | null)?.games ?? [];

/** Picks for the /games hero, today's first; empty when there is nothing to suggest. */
export function useGamesForYou(enabled: boolean): LoadState<GameForYouPick[]> {
	return useSignedInResource("/api/games/for-you", enabled, pickForYou).state;
}

/** Games the viewer marked Playing, newest first. */
export function useGamesPlaying(enabled: boolean): {
	state: LoadState<GamePlayingEntry[]>;
	reload: () => void;
} {
	return useSignedInResource("/api/games/me/playing", enabled, pickPlaying);
}

const pickMedia = (json: unknown): GameMedia => json as GameMedia;

async function fetchGameJson(path: string): Promise<unknown> {
	const res = await fetch(`${stillApiOrigin()}${path}`, {
		credentials: "include",
	});
	if (!res.ok) throw new Error(`${path} ${res.status}`);
	return res.json();
}

/** Steam trailers and clips for one hero pick. */
export async function fetchGameHeroMedia(
	igdbId: number,
	steamAppId: number,
): Promise<GameMedia> {
	return pickMedia(
		await fetchGameJson(`/api/games/${igdbId}/media?steam=${steamAppId}`),
	);
}

/** What the hero needs from `GET /api/games/:id` (fetching it also saves the game row the actions need). */
export type GameHeroDetail = {
	titleLogoUrl: string | null;
	platforms: string[];
	averageRating: number | null;
	inWishlist: boolean;
	hasLog: boolean;
};

const pickHeroDetail = (json: unknown): GameHeroDetail => {
	const data = (json ?? {}) as {
		titleLogoUrl?: string | null;
		about?: { platforms?: string[] };
		community?: { averageRating?: number | null };
		viewerWishlist?: boolean;
		viewerLog?: unknown;
	};
	return {
		titleLogoUrl: data.titleLogoUrl ?? null,
		platforms: data.about?.platforms ?? [],
		averageRating: data.community?.averageRating ?? null,
		inWishlist: data.viewerWishlist === true,
		hasLog: data.viewerLog != null,
	};
};

/** Logo, platforms and the viewer's wishlist/log state for one hero pick. */
export async function fetchGameHeroDetail(
	igdbId: number,
): Promise<GameHeroDetail> {
	return pickHeroDetail(await fetchGameJson(`/api/games/${igdbId}`));
}
