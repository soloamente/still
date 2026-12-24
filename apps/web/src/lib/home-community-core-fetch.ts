import type { FeedPerson } from "@/components/feed/feed-person-avatar";
import {
	type CommunityListing,
	type CommunityTitleColumns,
	toCommunityListing,
} from "@/lib/community-listing";
import type { CuratorSpotlightPatron } from "@/lib/creator-recognition";
import {
	type ActivityFeedCursor,
	activityFeedCursorFromItem,
	coerceActivityTimestamp,
	type HomeCommunityActivityItem,
	parseFeedApiActivityItems,
} from "@/lib/home-community-activity";
import type { HomeCommunityFeed } from "@/lib/home-community-feed";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import { toListBoardRow } from "@/lib/list-board-row";
import {
	type ListLobbySeed,
	listBoardRowToLobbySeed,
} from "@/lib/lists-lobby-order";
import type { serverApi } from "@/lib/server-api";
import {
	COMMUNITY_ACTIVITY_LIMIT,
	COMMUNITY_LISTS_LIMIT,
	COMMUNITY_REVIEWS_LIMIT,
} from "@/lib/still-api-fetch";

export type HomeCommunityReviewRow = {
	id: string;
	userId: string;
	title: string | null;
	body: string;
	rating: number | null;
	likesCount: number;
	commentsCount: number;
	publishedAt: string;
	containsSpoilers: boolean;
	/** Whether the signed-in viewer already likes it. */
	viewerLiked: boolean;
	audioUrl?: string | null;
	audioDurationMs?: number | null;
	author: FeedPerson;
	listing: CommunityListing | null;
};

/** One `/api/reviews/recent` or feed review row → card data (shared RSC + client). */
export function mapCommunityReviewRow(
	raw: unknown,
): HomeCommunityReviewRow | null {
	const row = raw as {
		review: {
			id: string;
			userId: string;
			title: string | null;
			body: string;
			rating: number | null;
			likesCount: number;
			commentsCount: number;
			publishedAt: string | Date;
			audioUrl?: string | null;
			audioDurationMs?: number | null;
			containsSpoilers?: boolean;
		};
		viewerLiked?: boolean;
	} & FeedPerson &
		CommunityTitleColumns;
	const r = row.review;
	if (!r?.id) return null;
	return {
		id: r.id,
		userId: r.userId,
		title: r.title,
		body: r.body,
		rating: r.rating,
		likesCount: r.likesCount ?? 0,
		commentsCount: r.commentsCount ?? 0,
		publishedAt: coerceActivityTimestamp(r.publishedAt),
		containsSpoilers: r.containsSpoilers ?? false,
		viewerLiked: row.viewerLiked ?? false,
		audioUrl: r.audioUrl ?? null,
		audioDurationMs: r.audioDurationMs ?? null,
		author: { user: row.user, profile: row.profile },
		listing: toCommunityListing(row),
	};
}

type HomeApi = Awaited<ReturnType<typeof serverApi>>;

type HomeSession = {
	user?: { id: string } | null;
} | null;

/** The separate requests behind the Community tabs. */
export type CommunitySeedPart =
	| "lists"
	| "reviews"
	| "topRated"
	| "following"
	| "discover";

export type CommunityFeedSeed = {
	/** Requests that failed, so an error never reads as "nothing here". */
	failedParts: CommunitySeedPart[];
	listSeeds: ListLobbySeed[];
	/** Total public lists in the active community period (likes-ordered lobby). */
	listTotalCount: number;
	reviews: HomeCommunityReviewRow[];
	/** Engagement-ranked page-1 seed for **Top rated** sort. */
	topRatedReviews: HomeCommunityReviewRow[];
	activityItems: HomeCommunityActivityItem[];
	/** Public discover snapshot for **Discover** activity scope. */
	discoverActivityItems: HomeCommunityActivityItem[];
	curatorSpotlights: CuratorSpotlightPatron[];
	/** Page 2 for offset feeds (lists/reviews); null when seed is the whole set. */
	initialListCursor: number | null;
	initialReviewCursor: number | null;
	/** Page 2 cursor for engagement-ranked reviews. */
	initialTopRatedCursor: number | null;
	/** Composite cursor for activity infinite scroll; null when no more. */
	initialActivityCursor: ActivityFeedCursor | null;
};

type SeedResponse = { data: unknown; error?: unknown };

function toFailedSeedResponse(error: unknown): SeedResponse {
	console.error("[community] feed request failed", error);
	return { data: null, error };
}

function failedSeedParts(
	parts: Partial<Record<CommunitySeedPart, SeedResponse>>,
): CommunitySeedPart[] {
	return (Object.keys(parts) as CommunitySeedPart[]).filter((part) =>
		Boolean(parts[part]?.error),
	);
}

const EMPTY_COMMUNITY_SEED: CommunityFeedSeed = {
	failedParts: [],
	listSeeds: [],
	listTotalCount: 0,
	reviews: [],
	topRatedReviews: [],
	activityItems: [],
	discoverActivityItems: [],
	curatorSpotlights: [],
	initialListCursor: null,
	initialReviewCursor: null,
	initialTopRatedCursor: null,
	initialActivityCursor: null,
};

/**
 * Community critical path — fetches ONLY the active feed (active period). Feeds the
 * infinite components their page-1 seed + the cursor that fetches page 2. Leaderboard
 * feeds return the empty seed (client-deferred).
 */
export async function fetchHomeCommunityFeedSeed(input: {
	api: HomeApi;
	session: HomeSession;
	feed: HomeCommunityFeed;
	period: HomeLeaderboardPeriod;
}): Promise<CommunityFeedSeed> {
	const periodQuery = { period: input.period, tz: "UTC" as const };

	if (input.feed === "lists") {
		const [listsRes, curatorsRes] = await Promise.all([
			input.api.api.lists
				.get({
					query: { limit: String(COMMUNITY_LISTS_LIMIT), ...periodQuery },
				})
				.catch(toFailedSeedResponse),
			input.api.api.profiles.curators.spotlight
				.get({ query: { limit: "6" } })
				.catch(() => ({ data: { patrons: [] } })),
		]);
		const listsPayload = listsRes.data as
			| { items?: unknown[]; total?: number }
			| null
			| undefined;
		const rawLists = listsPayload?.items ?? [];
		const listSeeds = rawLists.map(toListBoardRow).map(listBoardRowToLobbySeed);
		const listTotalCount =
			typeof listsPayload?.total === "number" &&
			Number.isFinite(listsPayload.total)
				? listsPayload.total
				: listSeeds.length;
		const curatorPayload = curatorsRes.data as
			| { patrons?: CuratorSpotlightPatron[] }
			| null
			| undefined;
		return {
			...EMPTY_COMMUNITY_SEED,
			failedParts: failedSeedParts({ lists: listsRes }),
			listSeeds,
			listTotalCount,
			curatorSpotlights: curatorPayload?.patrons ?? [],
			initialListCursor: listSeeds.length >= COMMUNITY_LISTS_LIMIT ? 2 : null,
		};
	}

	if (input.feed === "reviews") {
		const [reviewsRes, topRatedRes] = await Promise.all([
			input.api.api.reviews.recent
				.get({
					query: { limit: String(COMMUNITY_REVIEWS_LIMIT), ...periodQuery },
				})
				.catch(toFailedSeedResponse),
			input.api.api.reviews.recent
				.get({
					query: {
						limit: String(COMMUNITY_REVIEWS_LIMIT),
						order: "engagement",
						...periodQuery,
					},
				})
				.catch(toFailedSeedResponse),
		]);
		const rawReviews = (reviewsRes.data as unknown[]) ?? [];
		const reviews = rawReviews
			.map(mapCommunityReviewRow)
			.filter((r): r is HomeCommunityReviewRow => r != null);
		const rawTopRated = (topRatedRes.data as unknown[]) ?? [];
		const topRatedReviews = rawTopRated
			.map(mapCommunityReviewRow)
			.filter((r): r is HomeCommunityReviewRow => r != null);
		return {
			...EMPTY_COMMUNITY_SEED,
			failedParts: failedSeedParts({
				reviews: reviewsRes,
				topRated: topRatedRes,
			}),
			reviews,
			topRatedReviews,
			initialReviewCursor:
				rawReviews.length >= COMMUNITY_REVIEWS_LIMIT ? 2 : null,
			initialTopRatedCursor:
				rawTopRated.length >= COMMUNITY_REVIEWS_LIMIT ? 2 : null,
		};
	}

	if (input.feed === "activity") {
		const [discoverRes, activityRes]: [SeedResponse, SeedResponse | null] =
			await Promise.all([
				input.api.api.feed.discover
					.get({ query: periodQuery })
					.catch(toFailedSeedResponse),
				input.session
					? input.api.api.feed
							.get({
								query: {
									limit: String(COMMUNITY_ACTIVITY_LIMIT),
									...periodQuery,
								},
							})
							.catch(toFailedSeedResponse)
					: null,
			]);
		const discoverActivityItems = parseFeedApiActivityItems(
			discoverRes.data as {
				items?: { kind: string; at: string | Date; payload: unknown }[];
			},
		);

		if (!activityRes) {
			return {
				...EMPTY_COMMUNITY_SEED,
				failedParts: failedSeedParts({ discover: discoverRes }),
				discoverActivityItems,
				activityItems: discoverActivityItems,
			};
		}

		const activityItems = parseFeedApiActivityItems(
			activityRes.data as {
				items?: { kind: string; at: string | Date; payload: unknown }[];
			},
		);
		const last = activityItems[activityItems.length - 1];
		const initialActivityCursor =
			activityItems.length >= COMMUNITY_ACTIVITY_LIMIT && last
				? activityFeedCursorFromItem(last)
				: null;
		return {
			...EMPTY_COMMUNITY_SEED,
			failedParts: failedSeedParts({
				following: activityRes,
				discover: discoverRes,
			}),
			activityItems,
			discoverActivityItems,
			initialActivityCursor,
		};
	}

	// film-ranks / tv-ranks — leaderboards are client-deferred.
	return EMPTY_COMMUNITY_SEED;
}
