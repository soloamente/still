import type { ContentVisibility } from "@still/db";
import {
	comment,
	db,
	eventLog,
	game,
	log,
	movie,
	profile,
	reaction,
	review,
	reviewTranslation,
	user,
} from "@still/db";
import { reviewRoomId } from "@still/realtime";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { putAudioAsset } from "../lib/audio-store";
import {
	COMMUNITY_GAME_COLUMNS,
	COMMUNITY_MOVIE_COLUMNS,
} from "../lib/community-listing-columns";
import {
	communityOffset,
	parseCommunityPage,
} from "../lib/community-page-args";
import {
	resolveCommunityPeriodQuery,
	withinCommunityPeriod,
} from "../lib/community-period";
import { notifyPatronMentionsInContent } from "../lib/content-mention-notify";
import { contentPrivatePayload } from "../lib/content-private";
import {
	canViewContent,
	contentVisibilityWhere,
	resolveViewerFollow,
	visibilitySchema,
} from "../lib/content-visibility";
import { reviewEngagementOrderSql } from "../lib/creator-recognition";
import { makeId } from "../lib/cuid";
import { detectReviewLanguage } from "../lib/detect-language";
import {
	resolveReviewBodyAfterSteamRefresh,
	reviewListingIdError,
	reviewPatchFieldsOnBodyEdit,
	reviewPatchWhenSteamReviewMissing,
} from "../lib/game-review-route";
import { communityAuthorWhere } from "../lib/leaderboard-profile-eligibility";
import {
	areUsersMutualFollows,
	deliverNotification,
} from "../lib/notification-delivery";
import {
	fetchPatronAvatarBadgeMaps,
	patronAvatarBadgeFields,
} from "../lib/patron-avatar-badge";
import { readAvatarIsAnimatedPref } from "../lib/profile-media";
import { removePinnedReviewId } from "../lib/profile-pinned-reviews";
import {
	PUBLIC_PROFILE_COLUMNS,
	PUBLIC_USER_COLUMNS,
} from "../lib/public-person";
import { hit } from "../lib/rate-limit";
import { publishRealtimeEvent } from "../lib/realtime-publish";
import { cachedRead, cacheRedis } from "../lib/redis-cache";
import { formField } from "../lib/request-form";
import {
	assertEmailVerified,
	EmailVerificationRequiredError,
	emailVerificationRequiredBody,
	isPublicContentVisibility,
} from "../lib/require-verified-email";
import {
	assertReviewAudioUpload,
	buildReviewAudioBlobKey,
} from "../lib/review-audio";
import {
	assertValidReviewStillSlideKey,
	fetchReviewMovieScreenshots,
	resolveReviewStillSlide,
} from "../lib/review-movie-screenshots";
import { movieReviewNotificationHref } from "../lib/review-notification-href";
import { isValidReviewRatingStored } from "../lib/review-rating";
import {
	fetchViewerLikedReviewIds,
	readReviewReactionSnapshot,
	removeViewerReviewReaction,
} from "../lib/review-reactions";
import { reviewTranslationFingerprint } from "../lib/review-translation-fingerprint";
import { TranslationOutputError } from "../lib/review-translation-output";
import {
	createReviewTranslationProvider,
	isReviewTranslationConfigured,
	reviewTranslationModel,
} from "../lib/review-translation-provider";
import {
	type QuotaRedis,
	spendTranslationQuota,
	TranslationQuotaError,
} from "../lib/review-translation-quota";
import {
	normalizeLanguageTag,
	resolveReviewTranslation,
} from "../lib/review-translation-service";
import { MentionPlaceholderError } from "../lib/review-translation-tokens";
import { routeBody } from "../lib/route-body";
import { type SingleFlightRedis, singleFlight } from "../lib/single-flight";
import {
	parseViralReviewsLimit,
	viralReviewCandidateSql,
} from "../lib/viral-reviews-query";

const reviewRatingSchema = t.Optional(
	t.Union([t.Integer({ minimum: 0, maximum: 100 }), t.Null()]),
);

/**
 * Hot cache in front of the stored translation rows. The table is the source of
 * truth; this exists to keep repeat reads of a popular review off Neon.
 */
const REVIEW_TRANSLATION_CACHE_TTL_SEC = 24 * 60 * 60;

type CreateReviewBody = {
	movieId?: number;
	gameId?: number;
	logId?: string;
	title?: string;
	body: string;
	/** When true, empty body is allowed — client uploads voice in a follow-up POST. */
	hasVoiceAttachment?: boolean;
	rating?: number;
	containsSpoilers?: boolean;
	visibility?: ContentVisibility;
	stillSlideKey?: string | null;
};

type PatchReviewBody = {
	title?: string;
	body?: string;
	rating?: number;
	containsSpoilers?: boolean;
	visibility?: ContentVisibility;
	stillSlideKey?: string | null;
};

/** Fan out updated like/dislike counters to review reader subscribers. */
async function broadcastAndReturnReviewReactionSnapshot(
	reviewId: string,
	viewerId: string,
) {
	const snapshot = await readReviewReactionSnapshot(reviewId, viewerId);
	void publishRealtimeEvent(reviewRoomId(reviewId), {
		type: "reaction.updated",
		likesCount: snapshot.likesCount,
		dislikesCount: snapshot.dislikesCount,
	});
	return snapshot;
}

export const reviewsRoute = new Elysia({
	prefix: "/api/reviews",
	tags: ["reviews"],
})
	.use(context)
	.post(
		"/",
		async ({ body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!hit(`reviews:create:${user.id}`, { limit: 12, windowMs: 60_000 }).ok)
				return status(429, "Slow down");
			const body = routeBody<CreateReviewBody>(rawBody);
			const listingError = reviewListingIdError(body.movieId, body.gameId);
			if (listingError) return status(400, listingError);
			const isGameReview = body.gameId != null;
			let logId = body.logId ?? null;
			let rating = body.rating ?? null;

			if (rating == null && !isGameReview) {
				if (logId) {
					const [linkedLog] = await db
						.select({ rating: log.rating })
						.from(log)
						.where(and(eq(log.id, logId), eq(log.userId, user.id)))
						.limit(1);
					rating = linkedLog?.rating ?? null;
				} else if (body.movieId != null) {
					const [latestLog] = await db
						.select({ id: log.id, rating: log.rating })
						.from(log)
						.where(
							and(
								eq(log.userId, user.id),
								eq(log.movieId, body.movieId),
								isNotNull(log.rating),
							),
						)
						.orderBy(desc(log.watchedAt))
						.limit(1);
					if (latestLog) {
						logId = latestLog.id;
						rating = latestLog.rating;
					}
				}
			}

			if (rating != null && !isValidReviewRatingStored(rating)) {
				return status(400, "Invalid rating");
			}

			const bodyText = body.body.trim();
			const hasVoiceAttachment = body.hasVoiceAttachment === true;
			if (!hasVoiceAttachment && bodyText.length === 0) {
				return status(400, "Review body required");
			}
			if (bodyText.length > 20_000) {
				return status(400, "Review body too long");
			}

			const stillSlideKey = body.stillSlideKey ?? null;
			if (stillSlideKey && body.movieId != null) {
				const valid = await assertValidReviewStillSlideKey(
					body.movieId,
					stillSlideKey,
				);
				if (!valid) return status(400, "Invalid still");
			}

			let visibility = body.visibility ?? null;
			if (!visibility) {
				const [own] = await db
					.select({ d: profile.defaultVisibility })
					.from(profile)
					.where(eq(profile.userId, user.id))
					.limit(1);
				visibility = own?.d ?? "public";
			}

			if (isPublicContentVisibility(visibility)) {
				try {
					assertEmailVerified(user);
				} catch (e) {
					if (e instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw e;
				}
			}

			const id = makeId("rev");
			const [row] = await db
				.insert(review)
				.values({
					id,
					userId: user.id,
					movieId: isGameReview ? null : (body.movieId ?? null),
					gameId: isGameReview ? body.gameId! : null,
					logId,
					title: body.title ?? null,
					body: bodyText,
					sourceLanguage: detectReviewLanguage(bodyText),
					containsSpoilers: body.containsSpoilers ?? false,
					visibility,
					rating,
					stillSlideKey: isGameReview ? null : stillSlideKey,
				})
				.returning();
			await db.insert(eventLog).values({
				id: makeId("evt"),
				userId: user.id,
				kind: "review.created",
				payload: isGameReview
					? { reviewId: id, gameId: body.gameId }
					: { reviewId: id, movieId: body.movieId },
			});

			if (!isGameReview && body.movieId != null) {
				const [actorProfile] = await db
					.select({ displayName: profile.displayName })
					.from(profile)
					.where(eq(profile.userId, user.id))
					.limit(1);
				const [movieRow] = await db
					.select({ title: movie.title })
					.from(movie)
					.where(eq(movie.tmdbId, body.movieId))
					.limit(1);
				await notifyPatronMentionsInContent({
					body: bodyText,
					actorUserId: user.id,
					actorDisplayName: actorProfile?.displayName ?? user.name ?? "Someone",
					reviewId: id,
					movieId: body.movieId,
					listingTitle: movieRow?.title ?? null,
				});
			}

			return row;
		},
		{
			body: t.Object({
				movieId: t.Optional(t.Number()),
				gameId: t.Optional(t.Number()),
				logId: t.Optional(t.String()),
				title: t.Optional(t.String({ maxLength: 200 })),
				body: t.String({ maxLength: 20_000 }),
				hasVoiceAttachment: t.Optional(t.Boolean()),
				rating: reviewRatingSchema,
				containsSpoilers: t.Optional(t.Boolean()),
				visibility: t.Optional(visibilitySchema),
				stillSlideKey: t.Optional(t.Union([t.String(), t.Null()])),
			}),
		},
	)
	.post(
		"/:id/audio",
		async ({ params, body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`reviews:audio:${user.id}`, {
					limit: 10,
					windowMs: 3_600_000,
				}).ok
			) {
				return status(429, "Slow down");
			}

			const [existing] = await db
				.select()
				.from(review)
				.where(and(eq(review.id, params.id), isNull(review.removedAt)))
				.limit(1);
			if (!existing || existing.userId !== user.id) {
				return status(404, "Not found");
			}

			if (isPublicContentVisibility(existing.visibility)) {
				try {
					assertEmailVerified(user);
				} catch (e) {
					if (e instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw e;
				}
			}

			const file = formField(body, "file");
			if (!(file instanceof File)) return status(400, "Missing file");

			const durationRaw = formField(body, "durationMs");
			const durationMs =
				typeof durationRaw === "string"
					? Number.parseInt(durationRaw, 10)
					: Number.NaN;
			if (!Number.isFinite(durationMs)) {
				return status(400, "Invalid durationMs");
			}

			const uploadCheck = assertReviewAudioUpload({
				size: file.size,
				type: file.type,
				durationMs,
			});
			if (!uploadCheck.ok) {
				return status(400, {
					error: uploadCheck.message,
					code: uploadCheck.code,
				});
			}

			const key = buildReviewAudioBlobKey(
				user.id,
				existing.id,
				uploadCheck.mimeType,
			);
			const uploaded = await putAudioAsset(key, file, durationMs);
			if ("error" in uploaded) {
				const code = uploaded.code;
				if (code === "BLOB_UNCONFIGURED" || code === "BLOB_ACCESS_MISMATCH") {
					return status(code === "BLOB_UNCONFIGURED" ? 503 : 502, {
						error: uploaded.error,
						code,
						hint: uploaded.hint,
					});
				}
				return status(502, { error: uploaded.error, code });
			}

			const [updated] = await db
				.update(review)
				.set({
					audioUrl: uploaded.url,
					audioDurationMs: durationMs,
					audioMimeType: uploaded.mimeType,
				})
				.where(eq(review.id, params.id))
				.returning({
					audioUrl: review.audioUrl,
					audioDurationMs: review.audioDurationMs,
					audioMimeType: review.audioMimeType,
				});

			return (
				updated ?? {
					audioUrl: uploaded.url,
					audioDurationMs: durationMs,
					audioMimeType: uploaded.mimeType,
				}
			);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	// Translate a review into the reader's language. Sign-in required — anonymous
	// access would be an open faucet on a metered model.
	.post(
		"/:id/translate",
		async ({ params, body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isReviewTranslationConfigured()) {
				return status(503, "Translation is not available");
			}

			const body = routeBody<{ language: string }>(rawBody);
			const target = normalizeLanguageTag(body.language);
			if (!target) return status(400, "Invalid language");

			// Cheap per-process guard so a client cannot hammer the review lookup
			// below. It does NOT meter spend: the real burst + daily allowance is
			// charged in `translate` (Redis-backed), only when a model call
			// actually happens — cache and stored hits are free.
			if (
				!hit(`reviews:translate:req:${user.id}`, {
					limit: 120,
					windowMs: 60_000,
				}).ok
			) {
				return status(429, "Slow down");
			}

			const [existing] = await db
				.select()
				.from(review)
				.where(and(eq(review.id, params.id), isNull(review.removedAt)))
				.limit(1);
			if (!existing) return status(404, "Not found");

			// Same visibility gate as GET /:id — translation must not become a way
			// to read a review you cannot otherwise see.
			const follows = await resolveViewerFollow(user.id, existing.userId);
			if (
				!canViewContent({
					viewerId: user.id,
					authorId: existing.userId,
					visibility: existing.visibility,
					...follows,
				})
			) {
				return status(403, contentPrivatePayload("content"));
			}

			if (!existing.body.trim()) return status(400, "Nothing to translate");

			// The fingerprint (prompt version + model + title + body) is the
			// identity of a translation. Both the hot cache key and the stored row
			// are matched on it, so an edit — body OR title — or a model/prompt
			// change makes old text unreachable rather than relying on a delete
			// racing an in-flight translation.
			const fingerprint = reviewTranslationFingerprint({
				title: existing.title,
				body: existing.body,
				model: reviewTranslationModel(),
			});
			const flightId = `${existing.id}:${target}:${fingerprint.slice(0, 24)}`;
			const cacheKey = `sense:review-translation:${flightId}`;
			const lockKey = `sense:review-translation-lock:${flightId}`;
			const provider = createReviewTranslationProvider();
			const redis = await cacheRedis();

			try {
				return await cachedRead(
					redis,
					cacheKey,
					REVIEW_TRANSLATION_CACHE_TTL_SEC,
					// Single-flight: concurrent readers of the same untranslated
					// review share one model call instead of each paying for it.
					() =>
						singleFlight({
							// The real Upstash client satisfies this; `CacheRedis` is just the
							// narrower read-through slice.
							redis: redis as unknown as SingleFlightRedis | null,
							lockKey,
							resultKey: cacheKey,
							lockTtlSec: 90,
							waitMs: 20_000,
							pollMs: 500,
							run: () =>
								resolveReviewTranslation(
									{
										id: existing.id,
										body: existing.body,
										title: existing.title,
										sourceLanguage: existing.sourceLanguage,
										fingerprint,
									},
									target,
									{
										loadStored: async (reviewId, language, expected) => {
											const [row] = await db
												.select({
													title: reviewTranslation.title,
													body: reviewTranslation.body,
													model: reviewTranslation.model,
													sourceHash: reviewTranslation.sourceHash,
												})
												.from(reviewTranslation)
												.where(
													and(
														eq(reviewTranslation.reviewId, reviewId),
														eq(reviewTranslation.targetLanguage, language),
													),
												)
												.limit(1);
											// Stale (or pre-fingerprint) rows are a miss, not a hit.
											if (!row || row.sourceHash !== expected) return null;
											return {
												title: row.title,
												body: row.body,
												model: row.model,
											};
										},
										saveStored: async (input) => {
											// Upsert: a stale row for this review + language is replaced
											// rather than blocking the fresh translation forever.
											await db
												.insert(reviewTranslation)
												.values({
													id: makeId("rtr"),
													reviewId: input.reviewId,
													targetLanguage: input.language,
													title: input.title,
													body: input.body,
													model: input.model,
													sourceHash: input.fingerprint,
												})
												.onConflictDoUpdate({
													target: [
														reviewTranslation.reviewId,
														reviewTranslation.targetLanguage,
													],
													set: {
														title: input.title,
														body: input.body,
														model: input.model,
														sourceHash: input.fingerprint,
														createdAt: new Date(),
													},
												});
										},
										// Spend is charged here — the one place a model call is
										// certain — so cached and stored reads never cost quota.
										translate: async (request) => {
											await spendTranslationQuota(
												redis as unknown as QuotaRedis | null,
												user.id,
											);
											return provider.translate(request);
										},
									},
								),
						}),
				);
			} catch (error) {
				if (error instanceof TranslationQuotaError) {
					return status(
						429,
						error.reason === "daily"
							? "Daily translation limit reached"
							: "Slow down",
					);
				}
				// A mangled placeholder means the links in the body would be broken,
				// and an empty/implausible reply is a refusal or commentary — better
				// to fail and leave the reader on the original text.
				if (
					error instanceof MentionPlaceholderError ||
					error instanceof TranslationOutputError
				) {
					return status(502, "Translation could not be completed");
				}
				console.error("[reviews] translate failed", error);
				return status(502, "Translation failed");
			}
		},
		{
			params: t.Object({ id: t.String() }),
			body: t.Object({ language: t.String({ maxLength: 16 }) }),
		},
	)
	.patch(
		"/:id",
		async ({ params, body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in");
			const body = routeBody<PatchReviewBody>(rawBody);
			const [existing] = await db
				.select()
				.from(review)
				.where(eq(review.id, params.id))
				.limit(1);
			if (!existing || existing.userId !== user.id)
				return status(404, "Not found");
			const effectiveVisibility = body.visibility ?? existing.visibility;
			if (isPublicContentVisibility(effectiveVisibility)) {
				try {
					assertEmailVerified(user);
				} catch (e) {
					if (e instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw e;
				}
			}
			const nextRating =
				existing.logId != null
					? existing.rating
					: body.rating !== undefined
						? body.rating
						: existing.rating;
			if (nextRating != null && !isValidReviewRatingStored(nextRating)) {
				return status(400, "Invalid rating");
			}
			const nextBody = body.body !== undefined ? body.body.trim() : null;
			if (nextBody !== null) {
				if (nextBody.length === 0 && !existing.audioUrl) {
					return status(400, "Review body required without voice attachment");
				}
				if (nextBody.length > 20_000) {
					return status(400, "Review body too long");
				}
			}
			if (
				body.stillSlideKey !== undefined &&
				body.stillSlideKey !== null &&
				existing.movieId != null
			) {
				const valid = await assertValidReviewStillSlideKey(
					existing.movieId,
					body.stillSlideKey,
				);
				if (!valid) return status(400, "Invalid still");
			}
			const bodyChanged = nextBody !== null && nextBody !== existing.body;
			const steamSyncPatch =
				existing.gameId != null ? reviewPatchFieldsOnBodyEdit(bodyChanged) : {};
			const [updated] = await db
				.update(review)
				.set({
					title: body.title ?? existing.title,
					body: nextBody ?? existing.body,
					// Only re-detect when the text itself changed — an edit that just
					// flips visibility or rating must not churn the stored language.
					sourceLanguage:
						nextBody !== null
							? detectReviewLanguage(nextBody)
							: existing.sourceLanguage,
					containsSpoilers: body.containsSpoilers ?? existing.containsSpoilers,
					visibility: body.visibility ?? existing.visibility,
					rating: nextRating,
					stillSlideKey:
						body.stillSlideKey !== undefined
							? body.stillSlideKey
							: existing.stillSlideKey,
					...steamSyncPatch,
				})
				.where(eq(review.id, params.id))
				.returning();

			// Housekeeping only: correctness no longer depends on this. Stored rows
			// and the Redis key are matched on a fingerprint of title + body, so a
			// stale row is simply unreachable. Dropping them on a real text change
			// (body or title) just keeps dead rows out of the table. Skipped for
			// visibility/rating-only edits, which do not change what is translated.
			const titleChanged =
				body.title !== undefined && body.title !== existing.title;
			if (bodyChanged || titleChanged) {
				await db
					.delete(reviewTranslation)
					.where(eq(reviewTranslation.reviewId, params.id));
			}

			if (body.body !== undefined && existing.movieId != null) {
				const savedBody = body.body.trim();
				const [actorProfile] = await db
					.select({ displayName: profile.displayName })
					.from(profile)
					.where(eq(profile.userId, user.id))
					.limit(1);
				const [movieRow] = await db
					.select({ title: movie.title })
					.from(movie)
					.where(eq(movie.tmdbId, existing.movieId))
					.limit(1);
				await notifyPatronMentionsInContent({
					body: savedBody,
					actorUserId: user.id,
					actorDisplayName: actorProfile?.displayName ?? user.name ?? "Someone",
					reviewId: params.id,
					movieId: existing.movieId,
					listingTitle: movieRow?.title ?? null,
				});
			}

			return updated;
		},
		{
			params: t.Object({ id: t.String() }),
			body: t.Object({
				title: t.Optional(t.String({ maxLength: 200 })),
				body: t.Optional(t.String({ maxLength: 20_000 })),
				rating: reviewRatingSchema,
				containsSpoilers: t.Optional(t.Boolean()),
				visibility: t.Optional(visibilitySchema),
				stillSlideKey: t.Optional(t.Union([t.String(), t.Null()])),
			}),
		},
	)
	.delete(
		"/:id",
		async ({ params, user, status }) => {
			if (!user) return status(401, "Sign in");
			const [existing] = await db
				.select()
				.from(review)
				.where(eq(review.id, params.id))
				.limit(1);
			if (!existing || existing.userId !== user.id)
				return status(404, "Not found");

			const [prof] = await db
				.select({ pinnedReviewIds: profile.pinnedReviewIds })
				.from(profile)
				.where(eq(profile.userId, user.id))
				.limit(1);
			if (prof) {
				const next = removePinnedReviewId(prof.pinnedReviewIds, params.id);
				await db
					.update(profile)
					.set({ pinnedReviewIds: next })
					.where(eq(profile.userId, user.id));
			}

			await db
				.delete(reaction)
				.where(
					and(
						eq(reaction.parentType, "review"),
						eq(reaction.parentId, params.id),
					),
				);
			await db
				.delete(comment)
				.where(
					and(
						eq(comment.parentType, "review"),
						eq(comment.parentId, params.id),
					),
				);

			await db.delete(review).where(eq(review.id, params.id));
			return { ok: true };
		},
		{ params: t.Object({ id: t.String() }) },
	)
	// Engagement-ranked wit-sized reviews for the Community viral rail.
	.get(
		"/viral",
		async ({ query, user: currentUser }) => {
			const limit = parseViralReviewsLimit(query.limit);
			const { start, end } = resolveCommunityPeriodQuery(query);
			const rows = await db
				.select({
					review,
					movie,
					user: PUBLIC_USER_COLUMNS,
					profile: PUBLIC_PROFILE_COLUMNS,
				})
				.from(review)
				.leftJoin(movie, eq(review.movieId, movie.tmdbId))
				.leftJoin(user, eq(review.userId, user.id))
				.leftJoin(profile, eq(review.userId, profile.userId))
				.where(
					and(
						contentVisibilityWhere(
							currentUser?.id ?? null,
							review.userId,
							review.visibility,
						),
						isNull(review.removedAt),
						withinCommunityPeriod(review.publishedAt, start, end),
						viralReviewCandidateSql(),
					),
				)
				.orderBy(
					desc(reviewEngagementOrderSql()),
					desc(review.publishedAt),
					desc(review.id),
				)
				.limit(limit);
			return rows;
		},
		{
			query: t.Object({
				limit: t.Optional(t.String()),
				period: t.Optional(
					t.Union([
						t.Literal("week"),
						t.Literal("month"),
						t.Literal("year"),
						t.Literal("all"),
					]),
				),
				tz: t.Optional(t.String()),
			}),
		},
	)
	.get(
		"/:id",
		async ({ params, status, user: currentUser }) => {
			// Auth `currentUser` must not shadow the Drizzle `user` table used in joins below.
			const [row] = await db
				.select({
					review,
					movie,
					log,
					authorProfile: {
						...PUBLIC_PROFILE_COLUMNS,
						preferences: profile.preferences,
					},
					authorUser: PUBLIC_USER_COLUMNS,
				})
				.from(review)
				.leftJoin(movie, eq(review.movieId, movie.tmdbId))
				.leftJoin(log, eq(review.logId, log.id))
				.leftJoin(profile, eq(review.userId, profile.userId))
				.leftJoin(user, eq(review.userId, user.id))
				.where(and(eq(review.id, params.id), isNull(review.removedAt)))
				.limit(1);
			if (!row) return status(404, "Not found");
			const author = row.review.userId;
			const follows = await resolveViewerFollow(
				currentUser?.id ?? null,
				author,
			);
			if (
				!canViewContent({
					viewerId: currentUser?.id ?? null,
					authorId: author,
					visibility: row.review.visibility,
					...follows,
				})
			) {
				return status(403, contentPrivatePayload("content"));
			}
			// Viewer like/dislike + public counters.
			const reactionSnapshot = await readReviewReactionSnapshot(
				params.id,
				currentUser?.id ?? null,
			);
			const likedByProfiles = await db
				.select({
					displayName: profile.displayName,
					handle: profile.handle,
				})
				.from(reaction)
				.innerJoin(profile, eq(reaction.userId, profile.userId))
				.where(
					and(
						eq(reaction.parentType, "review"),
						eq(reaction.parentId, params.id),
						eq(reaction.kind, "like"),
					),
				)
				.orderBy(desc(reaction.createdAt))
				.limit(40);
			const handle = row.authorProfile?.handle?.trim();
			const displayName = row.authorProfile?.displayName?.trim();
			// Game reviews have no film, so no stills to pick from.
			const screenshots =
				row.review.movieId == null
					? []
					: await fetchReviewMovieScreenshots(row.review.movieId);
			const selectedStill = resolveReviewStillSlide(
				screenshots,
				row.review.stillSlideKey,
			);
			const [badgeMaps] = await Promise.all([
				fetchPatronAvatarBadgeMaps([author]),
			]);
			const { diaryMetalTier, planTier, staffRole } = patronAvatarBadgeFields(
				author,
				badgeMaps,
			);
			return {
				...row,
				// `preferences` is read below for the avatar flag and never sent.
				authorProfile: row.authorProfile && {
					userId: row.authorProfile.userId,
					handle: row.authorProfile.handle,
					displayName: row.authorProfile.displayName,
				},
				author:
					handle && displayName
						? {
								handle,
								displayName,
								image: row.authorUser?.image ?? null,
								avatarIsAnimated: readAvatarIsAnimatedPref(
									row.authorProfile?.preferences as
										| Record<string, unknown>
										| null
										| undefined,
								),
								diaryMetalTier,
								planTier,
								staffRole,
							}
						: null,
				screenshots,
				selectedStill,
				liked: reactionSnapshot.liked,
				disliked: reactionSnapshot.disliked,
				likesCount: reactionSnapshot.likesCount,
				dislikesCount: reactionSnapshot.dislikesCount,
				likedByProfiles,
				// Whether a translate control is worth showing at all: the engine is
				// configured, we know what language this is, and there is text to
				// translate. The client still compares against the reader's language.
				canTranslate:
					isReviewTranslationConfigured() &&
					Boolean(row.review.sourceLanguage) &&
					row.review.body.trim().length > 0,
			};
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.get(
		"/recent",
		async ({ query, user: currentUser }) => {
			const limit = Math.min(Number(query.limit ?? 20), 50);
			const page = parseCommunityPage(query.page);
			const { start, end } = resolveCommunityPeriodQuery(query);
			const orderEngagement = query.order === "engagement";
			const rows = await db
				.select({
					review,
					movie: COMMUNITY_MOVIE_COLUMNS,
					game: COMMUNITY_GAME_COLUMNS,
					user: PUBLIC_USER_COLUMNS,
					profile: {
						...PUBLIC_PROFILE_COLUMNS,
						// Read for the animated-portrait flag; never sent whole.
						preferences: profile.preferences,
					},
				})
				.from(review)
				.leftJoin(movie, eq(review.movieId, movie.tmdbId))
				.leftJoin(game, eq(review.gameId, game.igdbId))
				.leftJoin(user, eq(review.userId, user.id))
				.leftJoin(profile, eq(review.userId, profile.userId))
				.where(
					and(
						contentVisibilityWhere(
							currentUser?.id ?? null,
							review.userId,
							review.visibility,
						),
						isNull(review.removedAt),
						withinCommunityPeriod(review.publishedAt, start, end),
						communityAuthorWhere(currentUser?.id ?? null),
					),
				)
				.orderBy(
					...(orderEngagement
						? [
								desc(reviewEngagementOrderSql()),
								desc(review.publishedAt),
								desc(review.id),
							]
						: [desc(review.publishedAt), desc(review.id)]),
				)
				.limit(limit)
				.offset(communityOffset(page, limit));
			const [likedIds, badges] = await Promise.all([
				fetchViewerLikedReviewIds(
					currentUser?.id ?? null,
					rows.map((row) => row.review.id),
				),
				fetchPatronAvatarBadgeMaps([
					...new Set(rows.map((row) => row.review.userId)),
				]),
			]);
			return rows.map((row) => ({
				...row,
				profile: row.profile && {
					handle: row.profile.handle,
					displayName: row.profile.displayName,
					avatarIsAnimated: readAvatarIsAnimatedPref(row.profile.preferences),
					...patronAvatarBadgeFields(row.review.userId, badges),
				},
				viewerLiked: likedIds.has(row.review.id),
			}));
		},
		{
			query: t.Object({
				limit: t.Optional(t.String()),
				page: t.Optional(t.String()),
				order: t.Optional(
					t.Union([t.Literal("chronological"), t.Literal("engagement")]),
				),
				period: t.Optional(
					t.Union([
						t.Literal("week"),
						t.Literal("month"),
						t.Literal("year"),
						t.Literal("all"),
					]),
				),
				tz: t.Optional(t.String()),
			}),
		},
	)
	.get(
		"/popular",
		async ({ query, user: currentUser }) => {
			const limit = Math.min(Number(query.limit ?? 20), 50);
			const rows = await db
				.select({ review, movie })
				.from(review)
				.leftJoin(movie, eq(review.movieId, movie.tmdbId))
				.where(
					and(
						contentVisibilityWhere(
							currentUser?.id ?? null,
							review.userId,
							review.visibility,
						),
						isNull(review.removedAt),
					),
				)
				.orderBy(desc(review.likesCount), desc(review.publishedAt))
				.limit(limit);
			return rows;
		},
		{ query: t.Object({ limit: t.Optional(t.String()) }) },
	)
	// Toggle a like reaction. Uses the generic `reaction` table; updates
	// the denormalized counter on the review row.
	.post(
		"/:id/like",
		async ({ params, user, status }) => {
			if (!user) return status(401, "Sign in");
			// Reactions require the same visibility as reading the review.
			const [targetReview] = await db
				.select({
					userId: review.userId,
					visibility: review.visibility,
				})
				.from(review)
				.where(and(eq(review.id, params.id), isNull(review.removedAt)))
				.limit(1);
			if (!targetReview) return status(404, "Not found");
			const likeFollows = await resolveViewerFollow(
				user.id,
				targetReview.userId,
			);
			if (
				!canViewContent({
					viewerId: user.id,
					authorId: targetReview.userId,
					visibility: targetReview.visibility,
					...likeFollows,
				})
			) {
				return status(403, contentPrivatePayload("content"));
			}
			const [existing] = await db
				.select()
				.from(reaction)
				.where(
					and(
						eq(reaction.userId, user.id),
						eq(reaction.parentType, "review"),
						eq(reaction.parentId, params.id),
						eq(reaction.kind, "like"),
					),
				)
				.limit(1);
			if (existing) {
				await removeViewerReviewReaction(user.id, params.id, "like");
				return broadcastAndReturnReviewReactionSnapshot(params.id, user.id);
			}

			// Like and dislike are mutually exclusive on reviews.
			await removeViewerReviewReaction(user.id, params.id, "dislike");

			await db.insert(reaction).values({
				userId: user.id,
				parentType: "review",
				parentId: params.id,
				kind: "like",
			});
			await db
				.update(review)
				.set({ likesCount: sql`${review.likesCount} + 1` })
				.where(eq(review.id, params.id));
			await db.insert(eventLog).values({
				id: makeId("evt"),
				userId: user.id,
				kind: "review.liked",
				payload: { reviewId: params.id },
			});

			const [reviewRow] = await db
				.select({
					userId: review.userId,
					movieId: review.movieId,
					title: review.title,
				})
				.from(review)
				.where(eq(review.id, params.id))
				.limit(1);
			if (
				reviewRow &&
				reviewRow.userId !== user.id &&
				reviewRow.movieId != null
			) {
				const isMutual = await areUsersMutualFollows(user.id, reviewRow.userId);
				const [likerProfile] = await db
					.select({ displayName: profile.displayName })
					.from(profile)
					.where(eq(profile.userId, user.id))
					.limit(1);
				const from =
					likerProfile?.displayName?.trim() || user.name?.trim() || "Someone";
				await deliverNotification({
					userId: reviewRow.userId,
					kind: "review.liked",
					title: `${from} liked your review`,
					payload: {
						fromUserId: user.id,
						reviewId: params.id,
						movieId: reviewRow.movieId,
						href: movieReviewNotificationHref(reviewRow.movieId, params.id),
					},
					context: { actorUserId: user.id, isMutual },
				});
			}

			return broadcastAndReturnReviewReactionSnapshot(params.id, user.id);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/dislike",
		async ({ params, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`review-dislike:${user.id}`, { limit: 120, windowMs: 60_000 }).ok
			)
				return status(429, "Slow down");

			const [targetReview] = await db
				.select({
					userId: review.userId,
					visibility: review.visibility,
				})
				.from(review)
				.where(and(eq(review.id, params.id), isNull(review.removedAt)))
				.limit(1);
			if (!targetReview) return status(404, "Not found");
			const dislikeFollows = await resolveViewerFollow(
				user.id,
				targetReview.userId,
			);
			if (
				!canViewContent({
					viewerId: user.id,
					authorId: targetReview.userId,
					visibility: targetReview.visibility,
					...dislikeFollows,
				})
			) {
				return status(403, contentPrivatePayload("content"));
			}

			const [existing] = await db
				.select()
				.from(reaction)
				.where(
					and(
						eq(reaction.userId, user.id),
						eq(reaction.parentType, "review"),
						eq(reaction.parentId, params.id),
						eq(reaction.kind, "dislike"),
					),
				)
				.limit(1);
			if (existing) {
				await removeViewerReviewReaction(user.id, params.id, "dislike");
				return broadcastAndReturnReviewReactionSnapshot(params.id, user.id);
			}

			await removeViewerReviewReaction(user.id, params.id, "like");

			await db.insert(reaction).values({
				userId: user.id,
				parentType: "review",
				parentId: params.id,
				kind: "dislike",
			});
			await db
				.update(review)
				.set({ dislikesCount: sql`${review.dislikesCount} + 1` })
				.where(eq(review.id, params.id));

			return broadcastAndReturnReviewReactionSnapshot(params.id, user.id);
		},
		{ params: t.Object({ id: t.String() }) },
	);
