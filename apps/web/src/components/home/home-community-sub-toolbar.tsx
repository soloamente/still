"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { useHomeCommunityLobbyParams } from "@/components/home/home-community-lobby-params-context";
import { useLobbyNavigation } from "@/components/lobby/lobby-navigation-provider";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import {
	type HomeCommunityActivityScope,
	parseHomeCommunityActivityScope,
} from "@/lib/home-community-activity-scope";
import {
	HOME_COMMUNITY_RANK_KINDS,
	type HomeCommunityRankKind,
} from "@/lib/home-community-feed";
import {
	type HomeCommunityReviewSort,
	parseHomeCommunityReviewSort,
} from "@/lib/home-community-review-sort";
import { buildHomeLobbyHref } from "@/lib/home-lobby-url";

const REVIEW_SORTS: readonly { id: HomeCommunityReviewSort; label: string }[] =
	[
		{ id: "all", label: "Latest" },
		{ id: "most-liked", label: "Top rated" },
	];

const ACTIVITY_SCOPES: readonly {
	id: HomeCommunityActivityScope;
	label: string;
}[] = [
	{ id: "following", label: "Following" },
	{ id: "discover", label: "Discover" },
];

const RANK_KIND_SELECT_OPTIONS = HOME_COMMUNITY_RANK_KINDS.map(
	({ id, label }) => ({ value: id, label }),
);

/** Shows the tapped choice at once, then follows the URL when it catches up. */
function useTappedChoice<T extends string>(committed: T) {
	const [tapped, setTapped] = useState<T | null>(null);
	useEffect(() => {
		if (tapped === committed) setTapped(null);
	}, [tapped, committed]);
	return [tapped ?? committed, setTapped] as const;
}

/** The open tab's own choice: which ranks, which reviews, whose activity. */
export function HomeCommunitySubToolbar({ signedIn }: { signedIn: boolean }) {
	const selectId = useId();
	const searchParams = useSearchParams();
	const { navigate } = useLobbyNavigation();
	const { feed, period, rankKind, selectRankKind, prefetchRankKind } =
		useHomeCommunityLobbyParams();
	const [reviewSort, setReviewSort] = useTappedChoice(
		parseHomeCommunityReviewSort(searchParams.get("reviewSort")),
	);
	const [activityScope, setActivityScope] = useTappedChoice(
		parseHomeCommunityActivityScope(searchParams.get("activityScope")),
	);

	if (feed === "ranks") {
		return (
			<>
				<div className="hidden sm:block">
					<SegmentedPillToolbar
						layoutId="home-community-rank-kind-pill"
						aria-label="Rankings"
						compact
						value={rankKind}
						onChange={(next: HomeCommunityRankKind) => selectRankKind(next)}
						onOptionPointerEnter={prefetchRankKind}
						options={HOME_COMMUNITY_RANK_KINDS}
					/>
				</div>
				{/* Four chips and a period don't fit one phone line. */}
				<div className="sm:hidden">
					<StillPopoverSelect
						id={selectId}
						value={rankKind}
						onChange={(next) => selectRankKind(next as HomeCommunityRankKind)}
						options={RANK_KIND_SELECT_OPTIONS}
						placeholder="Rankings"
						listAriaLabel="Rankings"
						popoverSide="bottom"
						wrapperClassName="min-h-0 w-auto"
						triggerClassName="h-11 w-auto gap-1.5 rounded-full bg-background px-4 font-medium text-sm"
						contentClassName="w-auto min-w-40"
					/>
				</div>
			</>
		);
	}

	if (feed === "reviews") {
		return (
			<SegmentedPillToolbar
				layoutId="home-community-review-sort-pill"
				aria-label="Review order"
				compact
				value={reviewSort}
				onChange={(next: HomeCommunityReviewSort) => {
					setReviewSort(next);
					navigate(
						buildHomeLobbyHref({
							browse: "community",
							sort: "reviews",
							period,
							rankKind,
							reviewSort: next,
						}),
					);
				}}
				options={REVIEW_SORTS}
			/>
		);
	}

	if (feed === "activity" && signedIn) {
		return (
			<SegmentedPillToolbar
				layoutId="home-community-activity-scope-pill"
				aria-label="Whose activity"
				compact
				value={activityScope}
				onChange={(next: HomeCommunityActivityScope) => {
					setActivityScope(next);
					navigate(
						buildHomeLobbyHref({
							browse: "community",
							sort: "activity",
							period,
							rankKind,
							activityScope: next,
						}),
					);
				}}
				options={ACTIVITY_SCOPES}
			/>
		);
	}

	return null;
}
