import {
	db,
	follow,
	game,
	list,
	listItem,
	log,
	movie,
	profile,
	review,
	tv,
	user,
} from "@still/db";
import {
	and,
	desc,
	eq,
	exists,
	inArray,
	isNull,
	lt,
	lte,
	max,
	or,
	sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import {
	COMMUNITY_GAME_COLUMNS,
	COMMUNITY_MOVIE_COLUMNS,
	COMMUNITY_TV_COLUMNS,
} from "../lib/community-listing-columns";
import {
	communityPeriodQuery,
	resolveCommunityPeriodQuery,
	withinCommunityPeriod,
} from "../lib/community-period";
import { contentVisibilityWhere } from "../lib/content-visibility";
import { reviewEngagementOrderSql } from "../lib/creator-recognition";
import {
	enrichFeedActivityPayload,
	enrichFeedListRows,
	type FeedActivityKind,
	type FeedSortRow,
	feedAtMs,
	isFeedRowOlderThanCursor,
	listActivityAt,
	readFeedActorUserId,
	serializeFeedAt,
	sortFeedRows,
} from "../lib/feed-items";
import {
	type FeedRatingDivergencePayload,
	findFeedRatingDivergence,
} from "../lib/feed-rating-divergence";
import {
	communityAuthorWhere,
	leaderboardPublicProfileConditions,
} from "../lib/leaderboard-profile-eligibility";
import { fetchPatronAvatarBadgeMaps } from "../lib/patron-avatar-badge";
import { PUBLIC_USER_COLUMNS } from "../lib/public-person";
import { fetchViewerLikedReviewIds } from "../lib/review-reactions";

/** Public logs on Discover; the page groups them by person and day. */
const DISCOVER_LOG_LIMIT = 40;
const DISCOVER_LOGS_PER_PERSON = 10;

/** Timeline rows returned from `GET /api/feed` before serialization. */
type FeedMergedTimelineItem = {
	kind: FeedActivityKind;
	at: Date;
	payload: unknown;
};

function parseFeedCursor(query: {
	before?: string;
	beforeKind?: string;
	beforeId?: string;
}): FeedSortRow | null {
	if (typeof query.before !== "string" || query.before.length === 0)
		return null;
	const at = new Date(query.before);
	if (Number.isNaN(at.getTime())) return null;
	const kind = query.beforeKind as FeedActivityKind | undefined;
	if (kind && typeof query.beforeId === "string" && query.beforeId.length > 0) {
		return { kind, at, id: query.beforeId };
	}
	return null;
}

function feedRowIdFromMerged(row: FeedMergedTimelineItem): string {
	if (row.kind === "divergence") {
		const payload = row.payload as FeedRatingDivergencePayload;
		return payload.movieId != null
			? `m:${payload.movieId}`
			: `t:${payload.tvId ?? "unknown"}`;
	}
	const pl = row.payload as {
		log?: { id: string };
		review?: { id: string };
		list?: { id: string };
	};
	if (row.kind === "log") return pl.log?.id ?? "";
	if (row.kind === "review") return pl.review?.id ?? "";
	return pl.list?.id ?? "";
}

function feedReviewIds(rows: readonly { payload: unknown }[]): string[] {
	return rows.flatMap((row) => {
		const id = (row.payload as { review?: { id: string } }).review?.id;
		return id ? [id] : [];
	});
}

/** Marks review rows the viewer already likes, so the heart starts filled. */
function withViewerLiked<T>(payload: T, likedIds: ReadonlySet<string>): T {
	const id = (payload as { review?: { id: string } }).review?.id;
	return id ? { ...payload, viewerLiked: likedIds.has(id) } : payload;
}

/**
 * Personalized activity feed: logs + reviews + new lists from people the
 * viewer follows (plus themselves), interleaved by time. v1 fetches each
 * stream separately and merges in-app so the SQL stays understandable.
 */
export const feedRoute = new Elysia({ prefix: "/api/feed", tags: ["feed"] })
	.use(context)
	.get(
		"/",
		async ({ user: viewer, status, query }) => {
			if (!viewer) return status(401, "Sign in");
			const limit = Math.min(Number(query.limit ?? 40), 80);
			const fetchLimit = limit + 24;
			const { start, end } = resolveCommunityPeriodQuery(query);

			const compositeCursor = parseFeedCursor(query);
			const legacyBeforeDate =
				!compositeCursor &&
				typeof query.before === "string" &&
				query.before.length > 0
					? new Date(query.before)
					: null;
			const beforeDateRaw = compositeCursor?.at ?? legacyBeforeDate;
			const beforeCursor =
				beforeDateRaw instanceof Date
					? beforeDateRaw
					: beforeDateRaw != null
						? new Date(beforeDateRaw)
						: null;
			const beforeValid =
				beforeCursor != null && !Number.isNaN(beforeCursor.getTime());

			// Diary rows surface by when the patron logged — not backdated watchedAt.
			const logBefore = beforeValid
				? compositeCursor
					? lte(log.createdAt, beforeCursor)
					: lt(log.createdAt, beforeCursor)
				: undefined;
			const reviewBefore = beforeValid
				? compositeCursor
					? lte(review.publishedAt, beforeCursor)
					: lt(review.publishedAt, beforeCursor)
				: undefined;

			const following = await db
				.select({ id: follow.followingId })
				.from(follow)
				.where(eq(follow.followerId, viewer.id));
			const ids = [viewer.id, ...following.map((f) => f.id)];

			// Latest title add per list — drives list activity time (not metadata edits).
			const latestListAdded = db
				.select({
					listId: listItem.listId,
					latestAddedAt: max(listItem.addedAt).as("latestAddedAt"),
				})
				.from(listItem)
				.groupBy(listItem.listId)
				.as("latestListAdded");

			const listActivityAtSql = sql<Date>`GREATEST(${list.createdAt}, COALESCE(${latestListAdded.latestAddedAt}, ${list.createdAt}))`;
			const listBefore = beforeValid
				? compositeCursor
					? lte(listActivityAtSql, beforeCursor)
					: lt(listActivityAtSql, beforeCursor)
				: undefined;

			const listPeriodWhere = or(
				withinCommunityPeriod(list.createdAt, start, end),
				exists(
					db
						.select({ one: sql`1` })
						.from(listItem)
						.where(
							and(
								eq(listItem.listId, list.id),
								withinCommunityPeriod(listItem.addedAt, start, end),
							),
						),
				),
			);

			const [logs, reviews, lists] = await Promise.all([
				db
					.select({
						log,
						movie: COMMUNITY_MOVIE_COLUMNS,
						tv: COMMUNITY_TV_COLUMNS,
						game: COMMUNITY_GAME_COLUMNS,
						user: PUBLIC_USER_COLUMNS,
						profile,
					})
					.from(log)
					.leftJoin(movie, eq(log.movieId, movie.tmdbId))
					.leftJoin(tv, eq(log.tvId, tv.tmdbId))
					.leftJoin(game, eq(log.gameId, game.igdbId))
					.leftJoin(user, eq(log.userId, user.id))
					.leftJoin(profile, eq(profile.userId, user.id))
					.where(
						and(
							inArray(log.userId, ids),
							isNull(log.removedAt),
							contentVisibilityWhere(viewer.id, log.userId, log.visibility),
							withinCommunityPeriod(log.createdAt, start, end),
							logBefore,
						),
					)
					.orderBy(desc(log.createdAt))
					.limit(fetchLimit),
				db
					.select({
						review,
						movie: COMMUNITY_MOVIE_COLUMNS,
						game: COMMUNITY_GAME_COLUMNS,
						user: PUBLIC_USER_COLUMNS,
						profile,
					})
					.from(review)
					.leftJoin(movie, eq(review.movieId, movie.tmdbId))
					.leftJoin(game, eq(review.gameId, game.igdbId))
					.leftJoin(user, eq(review.userId, user.id))
					.leftJoin(profile, eq(profile.userId, user.id))
					.where(
						and(
							contentVisibilityWhere(
								viewer.id,
								review.userId,
								review.visibility,
							),
							isNull(review.removedAt),
							inArray(review.userId, ids),
							withinCommunityPeriod(review.publishedAt, start, end),
							reviewBefore,
						),
					)
					.orderBy(desc(review.publishedAt))
					.limit(fetchLimit),
				db
					.select({
						list,
						user: PUBLIC_USER_COLUMNS,
						profile,
						latestItemAddedAt: latestListAdded.latestAddedAt,
					})
					.from(list)
					.leftJoin(latestListAdded, eq(list.id, latestListAdded.listId))
					.leftJoin(user, eq(list.userId, user.id))
					.leftJoin(profile, eq(profile.userId, user.id))
					.where(
						and(
							inArray(list.userId, ids),
							// Following someone doesn't open their private lists.
							or(eq(list.isPublic, true), eq(list.userId, viewer.id)),
							isNull(list.removedAt),
							listPeriodWhere,
							listBefore,
						),
					)
					.orderBy(desc(listActivityAtSql))
					.limit(fetchLimit),
			]);

			const listsEnriched = await enrichFeedListRows(lists);

			const mergedRows: FeedMergedTimelineItem[] = [
				...logs.map((row) => ({
					kind: "log" as const,
					at: row.log.createdAt,
					payload: row,
				})),
				...reviews
					.filter((r) => ids.includes(r.review.userId))
					.map((row) => ({
						kind: "review" as const,
						at: row.review.publishedAt,
						payload: row,
					})),
				...listsEnriched.map((row) => ({
					kind: "list" as const,
					at: listActivityAt(row.list, row.latestItemAddedAt),
					payload: row,
				})),
			];

			const sortable = mergedRows.map((row) => ({
				kind: row.kind,
				at: row.at,
				id: feedRowIdFromMerged(row),
				payload: row.payload,
			}));

			let filtered = sortable;
			if (compositeCursor) {
				filtered = sortable.filter((row) =>
					isFeedRowOlderThanCursor(row, compositeCursor),
				);
			}

			const merged = sortFeedRows(filtered).map((row) => ({
				kind: row.kind,
				at: row.at,
				payload: row.payload,
			}));

			const followingOnly = following.map((f) => f.id);
			const divergence =
				!beforeValid && followingOnly.length >= 2
					? await findFeedRatingDivergence({
							viewerId: viewer.id,
							followingUserIds: followingOnly,
							periodStart: start,
							periodEnd: end,
						})
					: null;

			if (divergence) {
				const divergenceRow: FeedMergedTimelineItem = {
					kind: "divergence",
					at: divergence.at,
					payload: divergence.payload satisfies FeedRatingDivergencePayload,
				};
				merged.splice(Math.min(3, merged.length), 0, divergenceRow);
			}

			const pageRows = merged.slice(0, limit);
			const actorIds = pageRows.flatMap((row) => {
				if (row.kind === "divergence") {
					const payload = row.payload as FeedRatingDivergencePayload;
					return [payload.lowPatron.userId, payload.highPatron.userId];
				}
				const id = readFeedActorUserId(row.payload);
				return id ? [id] : [];
			});
			const [badges, likedIds] = await Promise.all([
				fetchPatronAvatarBadgeMaps([...new Set(actorIds)]),
				fetchViewerLikedReviewIds(viewer.id, feedReviewIds(pageRows)),
			]);

			const items = pageRows.map((row) => ({
				kind: row.kind,
				at: serializeFeedAt(row.at),
				payload:
					row.kind === "divergence"
						? row.payload
						: withViewerLiked(
								enrichFeedActivityPayload(row.payload, badges),
								likedIds,
							),
			}));

			return { items };
		},
		{
			query: t.Composite([
				t.Object({
					limit: t.Optional(t.String()),
					before: t.Optional(t.String()),
					beforeKind: t.Optional(
						t.Union([
							t.Literal("log"),
							t.Literal("review"),
							t.Literal("list"),
							t.Literal("divergence"),
						]),
					),
					beforeId: t.Optional(t.String()),
				}),
				communityPeriodQuery,
			]),
		},
	)
	// Public discovery feed: newest public logs with the period's most engaged
	// reviews and lists.
	.get(
		"/discover",
		async ({ query, user: viewer }) => {
			const { start, end } = resolveCommunityPeriodQuery(query);
			// An import adds hundreds of logs at once; without a cap per person it
			// would push everyone else out of the newest rows.
			const publicLogWhere = and(
				eq(log.visibility, "public"),
				isNull(log.removedAt),
				withinCommunityPeriod(log.createdAt, start, end),
			);
			const rankedLogs = db
				.select({
					id: log.id,
					place:
						sql<number>`row_number() over (partition by ${log.userId} order by ${log.createdAt} desc, ${log.id} desc)`.as(
							"place",
						),
				})
				.from(log)
				.where(publicLogWhere)
				.as("ranked_logs");
			const [recentLogs, topReviews, topLists] = await Promise.all([
				db
					.select({
						log,
						movie: COMMUNITY_MOVIE_COLUMNS,
						tv: COMMUNITY_TV_COLUMNS,
						game: COMMUNITY_GAME_COLUMNS,
						user: PUBLIC_USER_COLUMNS,
						profile,
					})
					.from(log)
					.innerJoin(
						rankedLogs,
						and(
							eq(rankedLogs.id, log.id),
							lte(rankedLogs.place, DISCOVER_LOGS_PER_PERSON),
						),
					)
					.innerJoin(user, eq(log.userId, user.id))
					.innerJoin(profile, eq(profile.userId, user.id))
					.leftJoin(movie, eq(log.movieId, movie.tmdbId))
					.leftJoin(tv, eq(log.tvId, tv.tmdbId))
					.leftJoin(game, eq(log.gameId, game.igdbId))
					.where(and(publicLogWhere, ...leaderboardPublicProfileConditions([])))
					.orderBy(desc(log.createdAt), desc(log.id))
					.limit(DISCOVER_LOG_LIMIT),
				db
					.select({
						review,
						movie: COMMUNITY_MOVIE_COLUMNS,
						game: COMMUNITY_GAME_COLUMNS,
						user: PUBLIC_USER_COLUMNS,
						profile,
					})
					.from(review)
					.leftJoin(movie, eq(review.movieId, movie.tmdbId))
					.leftJoin(game, eq(review.gameId, game.igdbId))
					.leftJoin(user, eq(review.userId, user.id))
					.leftJoin(profile, eq(profile.userId, user.id))
					.where(
						and(
							contentVisibilityWhere(null, review.userId, review.visibility),
							isNull(review.removedAt),
							withinCommunityPeriod(review.publishedAt, start, end),
							communityAuthorWhere(viewer?.id ?? null),
						),
					)
					.orderBy(desc(reviewEngagementOrderSql()), desc(review.publishedAt))
					.limit(20),
				db
					.select({ list, user: PUBLIC_USER_COLUMNS, profile })
					.from(list)
					.leftJoin(user, eq(list.userId, user.id))
					.leftJoin(profile, eq(profile.userId, user.id))
					.where(
						and(
							eq(list.isPublic, true),
							isNull(list.removedAt),
							withinCommunityPeriod(list.updatedAt, start, end),
							communityAuthorWhere(viewer?.id ?? null),
						),
					)
					.orderBy(desc(list.likesCount), desc(list.updatedAt))
					.limit(12),
			]);
			const topListsEnriched = await enrichFeedListRows(topLists);

			const items = [
				...recentLogs.map((row) => ({
					kind: "log" as const,
					at: row.log.createdAt,
					payload: row,
				})),
				...topReviews.map((row) => ({
					kind: "review" as const,
					at: row.review.publishedAt,
					payload: row,
				})),
				...topListsEnriched.map((row) => ({
					kind: "list" as const,
					at: row.list.updatedAt,
					payload: row,
				})),
			].sort((a, b) => feedAtMs(b.at) - feedAtMs(a.at));

			const discoverActorIds = items.flatMap((row) => {
				const id = readFeedActorUserId(row.payload);
				return id ? [id] : [];
			});
			const [badges, likedIds] = await Promise.all([
				fetchPatronAvatarBadgeMaps([...new Set(discoverActorIds)]),
				fetchViewerLikedReviewIds(viewer?.id ?? null, feedReviewIds(items)),
			]);

			return {
				items: items.map((row) => ({
					kind: row.kind,
					at: serializeFeedAt(row.at),
					payload: withViewerLiked(
						enrichFeedActivityPayload(row.payload, badges),
						likedIds,
					),
				})),
			};
		},
		{ query: communityPeriodQuery },
	);
