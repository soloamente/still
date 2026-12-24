import {
	comment,
	db,
	eventLog,
	profile,
	reaction,
	review,
	user,
} from "@still/db";
import { reviewRoomId } from "@still/realtime";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";

import { context } from "../context";
import {
	readCommentReactionSnapshot,
	removeViewerCommentReaction,
} from "../lib/comment-reactions";
import { notifyPatronMentionsInContent } from "../lib/content-mention-notify";
import { contentPrivatePayload } from "../lib/content-private";
import { canViewContent, resolveViewerFollow } from "../lib/content-visibility";
import { makeId } from "../lib/cuid";
import { fetchDiaryLogCountsForUserIds } from "../lib/diary-metal-tier";
import { notifyOnReviewComment } from "../lib/notification-delivery";
import { serializePatronProfileForClient } from "../lib/profile-media";
import { PUBLIC_USER_COLUMNS } from "../lib/public-person";
import { hit } from "../lib/rate-limit";
import { publishRealtimeEvent } from "../lib/realtime-publish";
import { routeBody } from "../lib/route-body";

type CreateCommentBody = {
	parentType: string;
	parentId: string;
	body: string;
	replyToId?: string;
};

const parentTypes = ["review", "post", "list", "comment", "log"] as const;
type ParentType = (typeof parentTypes)[number];

/** Same visibility gate as GET /api/reviews/:id — comments must not bypass it. */
async function assertCanViewReviewParent(
	reviewId: string,
	viewerId: string | null,
): Promise<"ok" | "missing" | "private"> {
	const [parent] = await db
		.select({
			userId: review.userId,
			visibility: review.visibility,
		})
		.from(review)
		.where(and(eq(review.id, reviewId), isNull(review.removedAt)))
		.limit(1);
	if (!parent) return "missing";
	const follows = await resolveViewerFollow(viewerId, parent.userId);
	const allowed = canViewContent({
		viewerId,
		authorId: parent.userId,
		visibility: parent.visibility,
		...follows,
	});
	return allowed ? "ok" : "private";
}

export const commentsRoute = new Elysia({
	prefix: "/api/comments",
	tags: ["comments"],
})
	.use(context)
	.post(
		"/",
		async ({ body: rawBody, user: viewer, status }) => {
			if (!viewer) return status(401, "Sign in");
			if (!hit(`comment:${viewer.id}`, { limit: 60, windowMs: 60_000 }).ok)
				return status(429, "Slow down");
			const body = routeBody<CreateCommentBody>(rawBody);
			if (!parentTypes.includes(body.parentType as ParentType))
				return status(400, "Bad parentType");

			if (body.parentType === "review") {
				const access = await assertCanViewReviewParent(
					body.parentId,
					viewer.id,
				);
				if (access === "missing") return status(404, "Not found");
				if (access === "private")
					return status(403, contentPrivatePayload("content"));
			}

			const id = makeId("cmt");
			const [row] = await db
				.insert(comment)
				.values({
					id,
					parentType: body.parentType as ParentType,
					parentId: body.parentId,
					userId: viewer.id,
					body: body.body,
					replyToId: body.replyToId ?? null,
				})
				.returning();

			// Bump the denormalized counter on the parent (only review for v1; lists/posts later).
			if (body.parentType === "review") {
				await db
					.update(review)
					.set({ commentsCount: sql`${review.commentsCount} + 1` })
					.where(eq(review.id, body.parentId));
			}
			await db.insert(eventLog).values({
				id: makeId("evt"),
				userId: viewer.id,
				kind: "comment.created",
				payload: {
					commentId: id,
					parentType: body.parentType,
					parentId: body.parentId,
				},
			});

			if (body.parentType === "review") {
				const [reviewRow] = await db
					.select({
						userId: review.userId,
						movieId: review.movieId,
						title: review.title,
					})
					.from(review)
					.where(eq(review.id, body.parentId))
					.limit(1);
				let replyToUserId: string | null = null;
				if (body.replyToId) {
					const [parentComment] = await db
						.select({ userId: comment.userId })
						.from(comment)
						.where(eq(comment.id, body.replyToId))
						.limit(1);
					replyToUserId = parentComment?.userId ?? null;
				}
				const [commenterProfile] = await db
					.select({ displayName: profile.displayName })
					.from(profile)
					.where(eq(profile.userId, viewer.id))
					.limit(1);
				if (reviewRow?.movieId != null) {
					const commenterDisplayName =
						commenterProfile?.displayName ?? viewer.name ?? "Someone";
					await notifyOnReviewComment({
						reviewId: body.parentId,
						movieId: reviewRow.movieId,
						reviewAuthorId: reviewRow.userId,
						commenterId: viewer.id,
						commenterDisplayName,
						replyToUserId,
						reviewTitle: reviewRow.title,
					});
					await notifyPatronMentionsInContent({
						body: body.body,
						actorUserId: viewer.id,
						actorDisplayName: commenterDisplayName,
						reviewId: body.parentId,
						movieId: reviewRow.movieId,
						listingTitle: reviewRow.title,
						commentId: id,
					});
				}

				void publishRealtimeEvent(reviewRoomId(body.parentId), {
					type: "comment.created",
					commentId: id,
					preview: body.body.slice(0, 120),
				});
			}

			return row;
		},
		{
			body: t.Object({
				parentType: t.String(),
				parentId: t.String(),
				body: t.String({ minLength: 1, maxLength: 4000 }),
				replyToId: t.Optional(t.String()),
			}),
		},
	)
	.delete(
		"/:id",
		async ({ params, user: viewer, status }) => {
			if (!viewer) return status(401, "Sign in");
			const [existing] = await db
				.select()
				.from(comment)
				.where(eq(comment.id, params.id))
				.limit(1);
			if (!existing || existing.userId !== viewer.id)
				return status(404, "Not found");
			await db
				.update(comment)
				.set({ deletedAt: new Date(), body: "[deleted]" })
				.where(eq(comment.id, params.id));
			if (existing.parentType === "review") {
				await db
					.update(review)
					.set({ commentsCount: sql`greatest(${review.commentsCount} - 1, 0)` })
					.where(eq(review.id, existing.parentId));
			}
			return { ok: true };
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.patch(
		"/:id",
		async ({ params, body: rawBody, user: viewer, status }) => {
			if (!viewer) return status(401, "Sign in");
			if (!hit(`comment-edit:${viewer.id}`, { limit: 60, windowMs: 60_000 }).ok)
				return status(429, "Slow down");
			const body = routeBody<{ body: string }>(rawBody);
			const trimmed = body.body.trim();
			if (!trimmed) return status(400, "Empty comment");

			const [existing] = await db
				.select()
				.from(comment)
				.where(eq(comment.id, params.id))
				.limit(1);
			if (!existing || existing.userId !== viewer.id || existing.deletedAt)
				return status(404, "Not found");

			const [row] = await db
				.update(comment)
				.set({ body: trimmed, editedAt: new Date() })
				.where(eq(comment.id, params.id))
				.returning();

			if (existing.parentType === "review") {
				const [reviewRow] = await db
					.select({
						movieId: review.movieId,
						title: review.title,
					})
					.from(review)
					.where(eq(review.id, existing.parentId))
					.limit(1);
				if (reviewRow?.movieId != null) {
					const [editorProfile] = await db
						.select({ displayName: profile.displayName })
						.from(profile)
						.where(eq(profile.userId, viewer.id))
						.limit(1);
					await notifyPatronMentionsInContent({
						body: trimmed,
						actorUserId: viewer.id,
						actorDisplayName:
							editorProfile?.displayName ?? viewer.name ?? "Someone",
						reviewId: existing.parentId,
						movieId: reviewRow.movieId,
						listingTitle: reviewRow.title,
						commentId: params.id,
					});
				}
			}

			return row;
		},
		{
			params: t.Object({ id: t.String() }),
			body: t.Object({
				body: t.String({ minLength: 1, maxLength: 4000 }),
			}),
		},
	)
	.get(
		"/of/:parentType/:parentId",
		async ({ params, user: viewer, status }) => {
			if (params.parentType === "review") {
				const access = await assertCanViewReviewParent(
					params.parentId,
					viewer?.id ?? null,
				);
				if (access === "missing") return status(404, "Not found");
				if (access === "private")
					return status(403, contentPrivatePayload("content"));
			}

			const rows = await db
				.select({ comment, user: PUBLIC_USER_COLUMNS, profile })
				.from(comment)
				.leftJoin(user, eq(comment.userId, user.id))
				.leftJoin(profile, eq(profile.userId, user.id))
				.where(
					and(
						eq(comment.parentType, params.parentType as ParentType),
						eq(comment.parentId, params.parentId),
						isNull(comment.deletedAt),
					),
				)
				.orderBy(asc(comment.createdAt));

			const likedCommentIds = new Set<string>();
			const dislikedCommentIds = new Set<string>();
			if (viewer && rows.length > 0) {
				const commentIds = rows.map((row) => row.comment.id);
				const reactionRows = await db
					.select({ parentId: reaction.parentId, kind: reaction.kind })
					.from(reaction)
					.where(
						and(
							eq(reaction.userId, viewer.id),
							eq(reaction.parentType, "comment"),
							inArray(reaction.parentId, commentIds),
							inArray(reaction.kind, ["like", "dislike"]),
						),
					);
				for (const row of reactionRows) {
					if (row.kind === "like") likedCommentIds.add(row.parentId);
					if (row.kind === "dislike") dislikedCommentIds.add(row.parentId);
				}
			}

			const logCounts = await fetchDiaryLogCountsForUserIds(
				rows.map((row) => row.comment.userId),
			);

			return rows.map((row) => ({
				...row,
				profile: serializePatronProfileForClient(
					row.profile,
					logCounts.get(row.comment.userId) ?? 0,
				),
				liked: likedCommentIds.has(row.comment.id),
				disliked: dislikedCommentIds.has(row.comment.id),
			}));
		},
		{ params: t.Object({ parentType: t.String(), parentId: t.String() }) },
	)
	.post(
		"/:id/like",
		async ({ params, user: viewer, status }) => {
			if (!viewer) return status(401, "Sign in");
			if (
				!hit(`comment-like:${viewer.id}`, { limit: 120, windowMs: 60_000 }).ok
			)
				return status(429, "Slow down");

			const [commentRow] = await db
				.select()
				.from(comment)
				.where(eq(comment.id, params.id))
				.limit(1);
			if (!commentRow || commentRow.deletedAt) return status(404, "Not found");

			const [existing] = await db
				.select()
				.from(reaction)
				.where(
					and(
						eq(reaction.userId, viewer.id),
						eq(reaction.parentType, "comment"),
						eq(reaction.parentId, params.id),
						eq(reaction.kind, "like"),
					),
				)
				.limit(1);

			if (existing) {
				await removeViewerCommentReaction(viewer.id, params.id, "like");
				return readCommentReactionSnapshot(params.id, viewer.id);
			}

			await removeViewerCommentReaction(viewer.id, params.id, "dislike");

			await db.insert(reaction).values({
				userId: viewer.id,
				parentType: "comment",
				parentId: params.id,
				kind: "like",
			});
			await db
				.update(comment)
				.set({ likesCount: sql`${comment.likesCount} + 1` })
				.where(eq(comment.id, params.id));

			return readCommentReactionSnapshot(params.id, viewer.id);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/dislike",
		async ({ params, user: viewer, status }) => {
			if (!viewer) return status(401, "Sign in");
			if (
				!hit(`comment-dislike:${viewer.id}`, { limit: 120, windowMs: 60_000 })
					.ok
			)
				return status(429, "Slow down");

			const [commentRow] = await db
				.select()
				.from(comment)
				.where(eq(comment.id, params.id))
				.limit(1);
			if (!commentRow || commentRow.deletedAt) return status(404, "Not found");

			const [existing] = await db
				.select()
				.from(reaction)
				.where(
					and(
						eq(reaction.userId, viewer.id),
						eq(reaction.parentType, "comment"),
						eq(reaction.parentId, params.id),
						eq(reaction.kind, "dislike"),
					),
				)
				.limit(1);

			if (existing) {
				await removeViewerCommentReaction(viewer.id, params.id, "dislike");
				return readCommentReactionSnapshot(params.id, viewer.id);
			}

			await removeViewerCommentReaction(viewer.id, params.id, "like");

			await db.insert(reaction).values({
				userId: viewer.id,
				parentType: "comment",
				parentId: params.id,
				kind: "dislike",
			});
			await db
				.update(comment)
				.set({ dislikesCount: sql`${comment.dislikesCount} + 1` })
				.where(eq(comment.id, params.id));

			return readCommentReactionSnapshot(params.id, viewer.id);
		},
		{ params: t.Object({ id: t.String() }) },
	);
