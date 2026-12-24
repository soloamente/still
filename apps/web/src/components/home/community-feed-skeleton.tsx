import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";

import { CommunityRanksSkeleton } from "@/components/home/community-ranks-skeleton";
import { HomeCommunityLobbyScroll } from "@/components/home/home-community-lobby-scroll";
import {
	type HomeCommunityFeed,
	isHomeLeaderboardFeed,
} from "@/lib/home-community-feed";
import {
	COMMUNITY_ACTIVITY_DAY_CLASSNAME,
	COMMUNITY_LIST_GRID_CLASSNAME,
	COMMUNITY_REVIEW_WALL_CLASSNAME,
} from "@/lib/home-community-lobby-layout";

const TILE_KEYS = ["a", "b", "c", "d", "e", "f"] as const;
const TIMELINE_HEIGHTS = ["h-40", "h-72", "h-48", "h-40"] as const;

function ListsShape() {
	return (
		<div
			className={`mx-auto w-full max-w-6xl pt-4 ${COMMUNITY_LIST_GRID_CLASSNAME}`}
		>
			{TILE_KEYS.map((key) => (
				<div key={key} className="flex flex-col gap-3">
					<ShimmerBone
						className="aspect-[400/357] w-full rounded-[1.75rem] bg-background"
						aria-hidden
					/>
					<ShimmerBone
						className="h-10 w-1/2 rounded-full bg-background"
						aria-hidden
					/>
				</div>
			))}
		</div>
	);
}

function ReviewsShape() {
	return (
		<div
			className={`mx-auto w-full max-w-6xl pt-2 ${COMMUNITY_REVIEW_WALL_CLASSNAME}`}
		>
			<ShimmerBone
				className="col-span-full h-104 rounded-[1.75rem] bg-background"
				aria-hidden
			/>
			{TILE_KEYS.map((key) => (
				<ShimmerBone
					key={key}
					className="h-96 rounded-[1.75rem] bg-background"
					aria-hidden
				/>
			))}
		</div>
	);
}

function ActivityShape() {
	return (
		<div
			className={`mx-auto w-full max-w-5xl pt-2 ${COMMUNITY_ACTIVITY_DAY_CLASSNAME}`}
		>
			<ShimmerBone
				className="h-6 w-20 rounded-full bg-background lg:mt-5"
				aria-hidden
			/>
			<div className="flex flex-col gap-3">
				{TIMELINE_HEIGHTS.map((height, index) => (
					<ShimmerBone
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholder rows
						key={index}
						className={`w-full rounded-[1.75rem] bg-background ${height}`}
						aria-hidden
					/>
				))}
			</div>
		</div>
	);
}

/** Holds the next tab's shape while its content loads. */
export function CommunityFeedSkeleton({ feed }: { feed: HomeCommunityFeed }) {
	if (isHomeLeaderboardFeed(feed)) {
		return (
			<HomeCommunityLobbyScroll>
				<CommunityRanksSkeleton />
			</HomeCommunityLobbyScroll>
		);
	}
	return (
		<HomeCommunityLobbyScroll>
			<div aria-busy aria-live="polite">
				<p className="sr-only">Loading {feed}…</p>
				{feed === "lists" ? <ListsShape /> : null}
				{feed === "reviews" ? <ReviewsShape /> : null}
				{feed === "activity" ? <ActivityShape /> : null}
			</div>
		</HomeCommunityLobbyScroll>
	);
}
