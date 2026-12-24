"use client";

import {
	type GameResource,
	useGameResource,
} from "@/lib/game-media-credits-client";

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

/** Mirrors `GameFacts` from `apps/server/src/lib/game-igdb-facts.ts`. */
export type GameLanguage = {
	name: string;
	audio: boolean;
	subtitles: boolean;
	interface: boolean;
};

export type GameLinkKind =
	| "official"
	| "wiki"
	| "wikipedia"
	| "reddit"
	| "discord"
	| "youtube"
	| "twitch";

export type GameRelease = { platform: string; date: string };

export type GameCompany = {
	id: number;
	name: string;
	logoUrl: string | null;
	developer: boolean;
	publisher: boolean;
};

export type GameFacts = {
	companies: GameCompany[];
	themes: string[];
	engines: string[];
	releases: GameRelease[];
	ageRatings: { board: string; label: string }[];
	languages: GameLanguage[];
	links: { kind: GameLinkKind; url: string }[];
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
	facts: GameFacts;
	/** IGDB's own picks, closest first. */
	similar: GameRelatedGame[];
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

export function useGameExtras(gameId: number): GameResource<GameDetailExtras> {
	return useGameResource<GameDetailExtras>(gameId, "extras");
}

/** Separate from extras: the awards source is slow and often busy. */
export function useGameAwards(
	gameId: number,
): GameResource<{ awards: GameAwardEntry[] }> {
	return useGameResource<{ awards: GameAwardEntry[] }>(gameId, "awards");
}
