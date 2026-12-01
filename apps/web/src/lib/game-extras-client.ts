"use client";

import { useEffect, useState } from "react";

import { stillApiOrigin } from "@/lib/still-api-origin";

/** Mirrors `GameDetailExtras` from `apps/server/src/lib/game-detail-extras.ts`. */
export type GameRelatedGame = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

export type GameAwardEntry = {
	ceremony: string;
	category: string | null;
	status: "won" | "nominated";
	year: number | null;
};

export type GameDetailExtras = {
	modes: string[];
	perspectives: string[];
	multiplayer: {
		onlineCoop: boolean;
		localCoop: boolean;
		splitscreen: boolean;
		lanCoop: boolean;
		dropIn: boolean;
		campaignCoop: boolean;
		onlineMax: number | null;
		localMax: number | null;
	} | null;
	critics: {
		metacritic: { score: number; url: string | null } | null;
		critics: { score: number; count: number } | null;
		players: { score: number; count: number } | null;
		steam: { label: string; positivePercent: number; total: number } | null;
	};
	awards: GameAwardEntry[];
	series: {
		name: string;
		games: (GameRelatedGame & { isCurrent: boolean })[];
	} | null;
	related: {
		expansions: GameRelatedGame[];
		dlcs: GameRelatedGame[];
		standalone: GameRelatedGame[];
		remakes: GameRelatedGame[];
		remasters: GameRelatedGame[];
	};
};

/** Info-tab extras — loaded after the page paints; `null` while loading or on failure. */
export function useGameExtras(gameId: number): GameDetailExtras | null {
	const [extras, setExtras] = useState<GameDetailExtras | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		setExtras(null);
		fetch(`${stillApiOrigin()}/api/games/${gameId}/extras`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) return;
				setExtras((await res.json()) as GameDetailExtras);
			})
			.catch(() => {
				// Aborted on unmount, or offline — the sections just stay hidden.
			});
		return () => controller.abort();
	}, [gameId]);

	return extras;
}
