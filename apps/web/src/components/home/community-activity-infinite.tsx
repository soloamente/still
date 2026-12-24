"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { CommunityActivityEntry } from "@/components/home/community-activity-entries";
import { CommunityInfiniteFooter } from "@/components/home/community-infinite-footer";
import {
	activityDayLabel,
	groupActivityByDay,
} from "@/lib/community-activity-days";
import {
	type ActivityFeedCursor,
	activityFeedCursorFromItem,
	type HomeCommunityActivityItem,
	homeCommunityActivityRowKey,
	parseFeedApiActivityItems,
	sortActivityItems,
} from "@/lib/home-community-activity";
import { COMMUNITY_ACTIVITY_DAY_CLASSNAME } from "@/lib/home-community-lobby-layout";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import {
	COMMUNITY_ACTIVITY_LIMIT,
	fetchCommunityActivity,
} from "@/lib/still-api-fetch";
import { useInfinitePager } from "@/lib/use-infinite-pager";

export function CommunityActivityInfinite({
	seeds,
	initialCursor,
	period,
	/** When false, render the bounded discover snapshot only (no load-more). */
	paginate,
}: {
	seeds: HomeCommunityActivityItem[];
	initialCursor: ActivityFeedCursor | null;
	period: HomeLeaderboardPeriod;
	paginate: boolean;
}) {
	const sortedSeeds = useMemo(() => sortActivityItems(seeds), [seeds]);

	const loadMore = useCallback(
		async (cursor: ActivityFeedCursor, signal: AbortSignal) => {
			const payload = await fetchCommunityActivity(
				period,
				readViewerTimeZone(),
				true,
				{
					before: cursor.before,
					beforeKind: cursor.beforeKind,
					beforeId: cursor.beforeId,
					signal,
				},
			);
			if (payload == null) return { error: true as const };
			const items = sortActivityItems(parseFeedApiActivityItems(payload));
			const last = items[items.length - 1];
			return {
				items,
				nextCursor:
					items.length >= COMMUNITY_ACTIVITY_LIMIT && last
						? activityFeedCursorFromItem(last)
						: null,
			};
		},
		[period],
	);

	const {
		items: rawItems,
		footerState,
		sentinelRef,
		retry,
	} = useInfinitePager<HomeCommunityActivityItem, ActivityFeedCursor>({
		seeds: sortedSeeds,
		initialCursor: paginate ? initialCursor : null,
		loadMore: paginate
			? loadMore
			: async () => ({ items: [], nextCursor: null }),
		getKey: homeCommunityActivityRowKey,
	});

	// The server can't know the viewer's zone, so days settle once mounted.
	const [timeZone, setTimeZone] = useState("UTC");
	useEffect(() => setTimeZone(readViewerTimeZone()), []);

	const days = useMemo(
		() => groupActivityByDay(sortActivityItems(rawItems), timeZone),
		[rawItems, timeZone],
	);

	return (
		<div className="flex flex-col gap-10">
			{days.map((day) => (
				<section
					key={day.key}
					aria-labelledby={`activity-${day.key}`}
					className={COMMUNITY_ACTIVITY_DAY_CLASSNAME}
				>
					<h3
						id={`activity-${day.key}`}
						className="font-semibold text-foreground text-lg leading-tight tracking-tight lg:sticky lg:top-28 lg:self-start lg:pt-5"
					>
						{activityDayLabel(day.key, new Date(), timeZone)}
					</h3>
					<ul className="flex min-w-0 flex-col gap-3">
						{day.entries.map((entry) => (
							<li key={entry.key}>
								<CommunityActivityEntry entry={entry} />
							</li>
						))}
					</ul>
				</section>
			))}
			{paginate ? (
				<CommunityInfiniteFooter
					footerState={footerState}
					sentinelRef={sentinelRef}
					retry={retry}
					loadingLabel="Loading more activity"
				/>
			) : null}
		</div>
	);
}
