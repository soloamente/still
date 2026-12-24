"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { CommunityActivityInfinite } from "@/components/home/community-activity-infinite";
import {
	CommunityFeedShell,
	CommunityListsFeedShell,
} from "@/components/home/community-feed-shell";
import { CommunityListsInfinite } from "@/components/home/community-lists-infinite";
import { CommunityRanksSkeleton } from "@/components/home/community-ranks-skeleton";
import { CommunityReviewsInfinite } from "@/components/home/community-reviews-infinite";
import { HomeCommunityEmpty } from "@/components/home/home-community-empty";
import { HomeCommunityLeaderboard } from "@/components/home/home-community-leaderboard";
import { useHomeCommunityLobbyParams } from "@/components/home/home-community-lobby-params-context";
import { HomeCommunityLobbyScroll } from "@/components/home/home-community-lobby-scroll";
import { MembersLeaderboard } from "@/components/members/members-leaderboard";
import { parseHomeCommunityActivityScope } from "@/lib/home-community-activity-scope";
import type { CommunityFeedSeed } from "@/lib/home-community-core-fetch";
import {
	type HomeCommunityFeed,
	type HomeCommunityRankKind,
	isFilmTvRankKind,
	isHomeLeaderboardFeed,
	isMembersRankKind,
} from "@/lib/home-community-feed";
import { parseHomeCommunityReviewSort } from "@/lib/home-community-review-sort";
import {
	type HomeLeaderboardPeriod,
	leaderboardPeriodLabel,
} from "@/lib/home-leaderboard-period";
import type { LeaderboardPayload } from "@/lib/home-leaderboard-types";
import { buildHomeLobbyHref } from "@/lib/home-lobby-url";
import type { MembersLeaderboardPayload } from "@/lib/members-leaderboard-types";

const BROWSE_MOVIES = {
	href: buildHomeLobbyHref({ browse: "movies", sort: "popular" }),
	label: "Browse movies",
};

/** " this week", or nothing for all time. */
function periodSuffix(period: HomeLeaderboardPeriod): string {
	return period === "all"
		? ""
		: ` this ${leaderboardPeriodLabel(period).toLowerCase()}`;
}

/** A tab whose request failed. Trying again reloads the page's data in place. */
function CommunityLoadFailed({ what }: { what: string }) {
	const router = useRouter();
	return (
		<HomeCommunityLobbyScroll>
			<HomeCommunityEmpty
				title={`Couldn't load ${what}`}
				description="Check your connection, then try again."
				onRetry={() => router.refresh()}
			/>
		</HomeCommunityLobbyScroll>
	);
}

/** A film, show or episode board before it arrives, or when it didn't. */
function CommunityRanksPending() {
	const { leaderboardsFailed, retryLeaderboards } =
		useHomeCommunityLobbyParams();

	return (
		<HomeCommunityLobbyScroll>
			{leaderboardsFailed ? (
				<HomeCommunityEmpty
					title="Couldn't load the ranks"
					description="Check your connection, then try again."
					onRetry={retryLeaderboards}
				/>
			) : (
				<CommunityRanksSkeleton />
			)}
		</HomeCommunityLobbyScroll>
	);
}

/**
 * Community browse body on `/home`: ranks, the lists shelf, the reviews wall or
 * the activity timeline.
 */
export function HomeCommunityLobby({
	feed,
	period,
	rankKind,
	seed,
	leaderboard,
	membersLeaderboard,
	monochromePeersOnHover,
	signedIn,
	viewerUserId,
}: {
	feed: HomeCommunityFeed;
	period: HomeLeaderboardPeriod;
	rankKind: HomeCommunityRankKind;
	seed: CommunityFeedSeed;
	leaderboard: LeaderboardPayload | null;
	membersLeaderboard: MembersLeaderboardPayload | null;
	monochromePeersOnHover: boolean;
	signedIn: boolean;
	viewerUserId: string | null;
}) {
	const within = periodSuffix(period);
	const searchParams = useSearchParams();
	const reviewSort = parseHomeCommunityReviewSort(
		searchParams.get("reviewSort"),
	);
	const mostLikedReviews = reviewSort === "most-liked";

	if (isHomeLeaderboardFeed(feed)) {
		if (isMembersRankKind(rankKind)) {
			return (
				<HomeCommunityLobbyScroll contentKey={`members-${rankKind}-${period}`}>
					<MembersLeaderboard
						initialData={membersLeaderboard}
						memberSort={rankKind}
						period={period}
						viewerUserId={viewerUserId}
					/>
				</HomeCommunityLobbyScroll>
			);
		}

		if (!leaderboard || !isFilmTvRankKind(rankKind)) {
			return <CommunityRanksPending />;
		}
		return (
			<HomeCommunityLobbyScroll contentKey={`ranks-${rankKind}-${period}`}>
				<HomeCommunityLeaderboard
					key={`${rankKind}-${period}`}
					kind={rankKind}
					data={leaderboard}
					viewerUserId={viewerUserId}
				/>
			</HomeCommunityLobbyScroll>
		);
	}

	if (feed === "lists") {
		if (seed.failedParts.includes("lists")) {
			return <CommunityLoadFailed what="lists" />;
		}
		if (seed.listSeeds.length === 0) {
			return (
				<HomeCommunityLobbyScroll>
					<HomeCommunityEmpty
						title={`No public lists${within || " yet"}`}
						description="Public lists show up here when someone makes or updates one."
						action={
							signedIn
								? { href: "/lists/new", label: "Create a list" }
								: { href: "/sign-up", label: "Create account" }
						}
					/>
				</HomeCommunityLobbyScroll>
			);
		}
		return (
			<CommunityListsFeedShell
				total={seed.listTotalCount}
				curatorSpotlights={seed.curatorSpotlights}
				period={period}
			>
				<CommunityListsInfinite
					seeds={seed.listSeeds}
					initialCursor={seed.initialListCursor}
					period={period}
					monochromePeersOnHover={monochromePeersOnHover}
				/>
			</CommunityListsFeedShell>
		);
	}

	if (feed === "reviews") {
		const reviewRows = mostLikedReviews ? seed.topRatedReviews : seed.reviews;
		if (seed.failedParts.includes(mostLikedReviews ? "topRated" : "reviews")) {
			return <CommunityLoadFailed what="reviews" />;
		}
		if (reviewRows.length === 0) {
			return (
				<HomeCommunityLobbyScroll>
					<HomeCommunityEmpty
						title={`No reviews${within || " yet"}`}
						description="Watch something, then write the first one from its page."
						action={BROWSE_MOVIES}
					/>
				</HomeCommunityLobbyScroll>
			);
		}
		return (
			<CommunityFeedShell
				heading={`${mostLikedReviews ? "Top rated" : "Latest"} reviews${within}`}
				className="mx-auto w-full max-w-6xl pt-2"
			>
				<CommunityReviewsInfinite
					seeds={reviewRows}
					initialCursor={
						mostLikedReviews
							? seed.initialTopRatedCursor
							: seed.initialReviewCursor
					}
					period={period}
					reviewSort={reviewSort}
				/>
			</CommunityFeedShell>
		);
	}

	const activityScope = parseHomeCommunityActivityScope(
		searchParams.get("activityScope"),
	);
	const isDiscoverScope = !signedIn || activityScope === "discover";
	const activityRows = isDiscoverScope
		? seed.discoverActivityItems
		: seed.activityItems;

	if (seed.failedParts.includes(isDiscoverScope ? "discover" : "following")) {
		return <CommunityLoadFailed what="activity" />;
	}

	if (activityRows.length === 0) {
		return (
			<HomeCommunityLobbyScroll>
				{isDiscoverScope ? (
					<HomeCommunityEmpty
						title={`No public activity${within || " yet"}`}
						description="Public logs, reviews and lists show up here."
						action={BROWSE_MOVIES}
					/>
				) : (
					<HomeCommunityEmpty
						title={`Nothing from people you follow${within || " yet"}`}
						description="Their logs, reviews and lists show up here. Discover has everyone else's."
						action={{
							href: buildHomeLobbyHref({
								browse: "community",
								sort: "activity",
								period,
								activityScope: "discover",
							}),
							label: "Open Discover",
						}}
					/>
				)}
			</HomeCommunityLobbyScroll>
		);
	}

	return (
		<CommunityFeedShell
			heading={
				isDiscoverScope
					? `Public activity${within}`
					: `Activity from people you follow${within}`
			}
			className="mx-auto w-full max-w-5xl pt-2"
		>
			<CommunityActivityInfinite
				seeds={activityRows}
				initialCursor={seed.initialActivityCursor}
				period={period}
				paginate={!isDiscoverScope}
			/>
		</CommunityFeedShell>
	);
}
