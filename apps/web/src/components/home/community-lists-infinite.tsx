"use client";

import { cn } from "@still/ui/lib/utils";
import { useCallback } from "react";

import { CommunityInfiniteFooter } from "@/components/home/community-infinite-footer";
import { ListLobbyPoster } from "@/components/list/list-lobby-poster";
import { COMMUNITY_LIST_GRID_CLASSNAME } from "@/lib/home-community-lobby-layout";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import { HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { toListBoardRow } from "@/lib/list-board-row";
import {
	type ListLobbySeed,
	listBoardRowToLobbySeed,
} from "@/lib/lists-lobby-order";
import {
	COMMUNITY_LISTS_LIMIT,
	fetchCommunityLists,
} from "@/lib/still-api-fetch";
import { useInfinitePager } from "@/lib/use-infinite-pager";

export function CommunityListsInfinite({
	seeds,
	initialCursor,
	period,
	monochromePeersOnHover,
}: {
	seeds: ListLobbySeed[];
	initialCursor: number | null;
	period: HomeLeaderboardPeriod;
	monochromePeersOnHover: boolean;
}) {
	const loadMore = useCallback(
		async (page: number, signal: AbortSignal) => {
			const raw = await fetchCommunityLists(period, readViewerTimeZone(), {
				page,
				signal,
			});
			if (raw == null) return { error: true as const };
			const items = raw.items.map((r) =>
				listBoardRowToLobbySeed(toListBoardRow(r)),
			);
			return {
				items,
				nextCursor: items.length >= COMMUNITY_LISTS_LIMIT ? page + 1 : null,
			};
		},
		[period],
	);

	const { items, footerState, sentinelRef, retry } = useInfinitePager<
		ListLobbySeed,
		number
	>({
		seeds,
		initialCursor,
		loadMore,
		getKey: (l) => l.id,
	});

	return (
		<>
			{/* Shelf cards with the curator underneath — same card as `/lists`. */}
			<div
				className={cn(
					COMMUNITY_LIST_GRID_CLASSNAME,
					monochromePeersOnHover &&
						HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME,
				)}
			>
				{items.map((list, index) => (
					<ListLobbyPoster
						key={list.id}
						list={list}
						priority={index < 6}
						layout="shelf"
						showCurator
					/>
				))}
			</div>
			<CommunityInfiniteFooter
				footerState={footerState}
				sentinelRef={sentinelRef}
				retry={retry}
				loadingLabel="Loading more lists"
			/>
		</>
	);
}
