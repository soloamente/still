"use client";

import { useCallback } from "react";

import { CommunityInfiniteFooter } from "@/components/home/community-infinite-footer";
import { CommunityReviewCard } from "@/components/home/community-review-card";
import {
	type HomeCommunityReviewRow,
	mapCommunityReviewRow,
} from "@/lib/home-community-core-fetch";
import { COMMUNITY_REVIEW_WALL_CLASSNAME } from "@/lib/home-community-lobby-layout";
import type { HomeCommunityReviewSort } from "@/lib/home-community-review-sort";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import {
	COMMUNITY_REVIEWS_LIMIT,
	fetchCommunityReviewsRecent,
} from "@/lib/still-api-fetch";
import { useInfinitePager } from "@/lib/use-infinite-pager";

export function CommunityReviewsInfinite({
	seeds,
	initialCursor,
	period,
	reviewSort = "all",
}: {
	seeds: HomeCommunityReviewRow[];
	initialCursor: number | null;
	period: HomeLeaderboardPeriod;
	reviewSort?: HomeCommunityReviewSort;
}) {
	const topRated = reviewSort === "most-liked";
	const order = topRated ? "engagement" : "chronological";

	const loadMore = useCallback(
		async (page: number, signal: AbortSignal) => {
			const raw = await fetchCommunityReviewsRecent(
				period,
				readViewerTimeZone(),
				{ page, order, signal },
			);
			if (raw == null) return { error: true as const };
			const items = raw
				.map(mapCommunityReviewRow)
				.filter((r): r is HomeCommunityReviewRow => r != null);
			return {
				items,
				nextCursor: raw.length >= COMMUNITY_REVIEWS_LIMIT ? page + 1 : null,
			};
		},
		[order, period],
	);

	const { items, footerState, sentinelRef, retry } = useInfinitePager<
		HomeCommunityReviewRow,
		number
	>({
		seeds,
		initialCursor,
		loadMore,
		getKey: (r) => r.id,
	});

	const [first, ...others] = items;
	// Only a review with a picture can carry the wide card.
	const lead = first?.listing?.stillUrl ? first : null;
	const tiles = lead ? others : items;

	return (
		<>
			<ul className={COMMUNITY_REVIEW_WALL_CLASSNAME}>
				{lead ? (
					<li key={lead.id} className="col-span-full">
						<CommunityReviewCard review={lead} layout="lead" priority />
					</li>
				) : null}
				{tiles.map((review) => (
					<li key={review.id} className="min-w-0">
						<CommunityReviewCard review={review} layout="wall" />
					</li>
				))}
			</ul>
			<CommunityInfiniteFooter
				footerState={footerState}
				sentinelRef={sentinelRef}
				retry={retry}
				loadingLabel={
					topRated ? "Loading more top rated reviews" : "Loading more reviews"
				}
			/>
		</>
	);
}
