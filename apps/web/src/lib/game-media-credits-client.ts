"use client";

import { useEffect, useState } from "react";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Mirrors `GameMedia` in `apps/server/src/lib/game-steam-media.ts`. */
export type GameMediaTrailer = {
	id: string;
	name: string;
	thumbnailUrl: string;
	highlight: boolean;
	source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
};
export type GameMediaClip = { mp4Url: string; webmUrl: string | null };
export type GameMediaScreen = { thumbUrl: string; fullUrl: string };
export type GameMedia = {
	trailers: GameMediaTrailer[];
	clips: GameMediaClip[];
	screens: GameMediaScreen[];
};

/** Mirrors `GameCredits` in `apps/server/src/lib/game-credits-merge.ts`. */
export type GameCreditPerson = {
	name: string;
	imageUrl: string | null;
	tmdbPersonId: number | null;
};
export type GameCastEntry = {
	character: string;
	characterImageUrl: string | null;
	actor: GameCreditPerson | null;
};
export type GameCrewEntry = {
	role: "director" | "writer" | "composer" | "designer" | "producer";
} & GameCreditPerson;
export type GameCredits = { cast: GameCastEntry[]; crew: GameCrewEntry[] };

export type GameResource<T> =
	| { status: "loading" }
	| { status: "ready"; data: T }
	| { status: "error" };

/** One game endpoint, loaded after the page paints. */
export function useGameResource<T>(
	gameId: number,
	path: "media" | "credits" | "extras" | "awards",
): GameResource<T> {
	const [state, setState] = useState<GameResource<T>>({ status: "loading" });
	useEffect(() => {
		const controller = new AbortController();
		setState({ status: "loading" });
		fetch(`${stillApiOrigin()}/api/games/${gameId}/${path}`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) {
					setState({ status: "error" });
					return;
				}
				setState({ status: "ready", data: (await res.json()) as T });
			})
			.catch((error: unknown) => {
				// AbortError on unmount is expected — never surface it.
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				setState({ status: "error" });
			});
		return () => controller.abort();
	}, [gameId, path]);
	return state;
}

export function useGameMedia(gameId: number): GameResource<GameMedia> {
	return useGameResource<GameMedia>(gameId, "media");
}

export function useGameCredits(gameId: number): GameResource<GameCredits> {
	return useGameResource<GameCredits>(gameId, "credits");
}
