"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { useLobbyNavigation } from "@/components/lobby/lobby-navigation-provider";
import {
	buildProfileCategorySearch,
	PROFILE_CATEGORY_PARAM,
	type ProfileCategory,
	type ProfileGamesState,
	parseProfileCategory,
	parseProfileGamesState,
} from "@/lib/profile-category";

export interface ProfileCategoryState {
	category: ProfileCategory;
	games: ProfileGamesState;
	selectCategory: (category: ProfileCategory) => void;
	updateGames: (patch: Partial<ProfileGamesState>) => void;
}

/**
 * Category + Games controls live in the URL but change it with
 * `history.pushState`: the Games data loads on the client, so there is no
 * server round trip, reload or scroll jump. Back / forward restore it.
 */
export function useProfileCategory(): ProfileCategoryState {
	const searchParams = useSearchParams();
	// A Movies & TV chip navigation still in flight would land after our
	// pushState and drop `category`, flipping the view back — wait it out.
	const { isPending: lobbyNavigationPending } = useLobbyNavigation();
	const category = parseProfileCategory(
		searchParams.get(PROFILE_CATEGORY_PARAM),
	);
	const games = useMemo(
		() => parseProfileGamesState(searchParams),
		[searchParams],
	);

	const push = useCallback(
		(nextCategory: ProfileCategory, nextGames: ProfileGamesState) => {
			const search = buildProfileCategorySearch(
				searchParams.toString(),
				nextCategory,
				nextGames,
			);
			window.history.pushState(
				null,
				"",
				`${window.location.pathname}${search}${window.location.hash}`,
			);
		},
		[searchParams],
	);

	const selectCategory = useCallback(
		(next: ProfileCategory) => {
			if (next === category || lobbyNavigationPending) return;
			push(next, games);
		},
		[category, games, push, lobbyNavigationPending],
	);

	const updateGames = useCallback(
		(patch: Partial<ProfileGamesState>) => {
			push("games", { ...games, ...patch });
		},
		[games, push],
	);

	return { category, games, selectCategory, updateGames };
}
