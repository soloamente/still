"use client";

import type { ReactNode } from "react";

import { CommunityFeedSkeleton } from "@/components/home/community-feed-skeleton";
import { HomeCommunityLobby } from "@/components/home/home-community-lobby";
import {
	HomeCommunityLobbyParamsProvider,
	isSameCommunityView,
	useHomeCommunityLobbyParams,
} from "@/components/home/home-community-lobby-params-context";
import type { CommunityFeedSeed } from "@/lib/home-community-core-fetch";
import {
	type HomeCommunityFeed,
	type HomeCommunityRankKind,
	isFilmTvRankKind,
	isHomeLeaderboardFeed,
} from "@/lib/home-community-feed";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import type { MembersLeaderboardPayload } from "@/lib/members-leaderboard-types";

export function HomeCommunityPatronBody({
	monochromePeersOnHover,
	signedIn,
	viewerUserId,
}: {
	monochromePeersOnHover: boolean;
	signedIn: boolean;
	viewerUserId: string | null;
}) {
	const {
		feed,
		committedFeed,
		period,
		committedPeriod,
		rankKind,
		committedRankKind,
		seed,
		leaderboard,
		membersLeaderboard,
	} = useHomeCommunityLobbyParams();

	// Film, show and episode boards load in the browser, so they never wait on
	// the server page behind the tap.
	const hasOwnBoard = isHomeLeaderboardFeed(feed) && isFilmTvRankKind(rankKind);
	const lobbyBodyStale =
		!hasOwnBoard &&
		!isSameCommunityView(
			{ feed, period, rankKind },
			{
				feed: committedFeed,
				period: committedPeriod,
				rankKind: committedRankKind,
			},
		);

	if (lobbyBodyStale) {
		return (
			<div className="flex min-h-0 flex-1 flex-col">
				<CommunityFeedSkeleton feed={feed} />
			</div>
		);
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<HomeCommunityLobby
				feed={feed}
				period={period}
				rankKind={rankKind}
				seed={seed}
				leaderboard={leaderboard}
				membersLeaderboard={membersLeaderboard}
				monochromePeersOnHover={monochromePeersOnHover}
				signedIn={signedIn}
				viewerUserId={viewerUserId}
			/>
		</div>
	);
}

export function HomeCommunityPatronProviders({
	seed,
	feed,
	period,
	rankKind,
	membersLeaderboard,
	signedIn,
	children,
}: {
	seed: CommunityFeedSeed;
	feed: HomeCommunityFeed;
	period: HomeLeaderboardPeriod;
	rankKind: HomeCommunityRankKind;
	membersLeaderboard: MembersLeaderboardPayload | null;
	signedIn: boolean;
	children: ReactNode;
}) {
	return (
		<HomeCommunityLobbyParamsProvider
			seed={seed}
			feed={feed}
			period={period}
			rankKind={rankKind}
			membersLeaderboard={membersLeaderboard}
			signedIn={signedIn}
		>
			{children}
		</HomeCommunityLobbyParamsProvider>
	);
}
