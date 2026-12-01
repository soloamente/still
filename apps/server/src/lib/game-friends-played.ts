import type { StaffRole } from "@still/auth/permissions";
import { db, follow, log, profile, review, user } from "@still/db";
import type { PlanTierId } from "@still/plans";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { contentVisibilityWhere } from "./content-visibility";
import {
	fetchPatronAvatarBadgeMaps,
	patronAvatarBadgeFields,
} from "./patron-avatar-badge";
import { readAvatarIsAnimatedPref } from "./profile-media";

/** People shown in the Info-tab "From people you follow" section. */
const FRIENDS_VISIBLE = 12;
/** Review text shown on the card — the full review opens on Community. */
const EXCERPT_MAX = 280;

export type GameFriendPlay = {
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	planTier: PlanTierId;
	staffRole: StaffRole | null;
	/** playing · finished · dropped */
	status: string | null;
	hours: number | null;
	/** Stored tenths (0–100). */
	rating: number | null;
	liked: boolean;
	playedAt: string;
	review: {
		id: string;
		excerpt: string;
		containsSpoilers: boolean;
	} | null;
};

/** Plain-text review preview (mentions keep their title, markdown dropped). */
export function reviewExcerpt(body: string): string {
	const plain = body
		.replace(/@\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/[*_`>#]/g, "")
		.replace(/\s+/g, " ")
		.trim();
	if (plain.length <= EXCERPT_MAX) return plain;
	const cut = plain.slice(0, EXCERPT_MAX);
	const lastSpace = cut.lastIndexOf(" ");
	return `${cut.slice(0, lastSpace > 200 ? lastSpace : EXCERPT_MAX).trim()}…`;
}

/**
 * Followed patrons who logged this game, with their status, hours, score and
 * newest review — only what the viewer is allowed to see. Most recent first.
 */
export async function fetchFriendsWhoPlayedGame(
	viewerId: string,
	igdbId: number,
): Promise<{ entries: GameFriendPlay[]; total: number }> {
	const following = await db
		.select({ id: follow.followingId })
		.from(follow)
		.where(eq(follow.followerId, viewerId));
	const followingIds = following
		.map((row) => row.id)
		.filter((id) => id !== viewerId);
	if (followingIds.length === 0) return { entries: [], total: 0 };

	const logs = await db
		.select({
			userId: log.userId,
			gameStatus: log.gameStatus,
			gameHours: log.gameHours,
			rating: log.rating,
			liked: log.liked,
			watchedAt: log.watchedAt,
			name: user.name,
			image: user.image,
			handle: profile.handle,
			displayName: profile.displayName,
			preferences: profile.preferences,
		})
		.from(log)
		.innerJoin(user, eq(log.userId, user.id))
		.leftJoin(profile, eq(profile.userId, user.id))
		.where(
			and(
				eq(log.gameId, igdbId),
				inArray(log.userId, followingIds),
				isNull(log.removedAt),
				contentVisibilityWhere(viewerId, log.userId, log.visibility),
			),
		)
		.orderBy(desc(log.watchedAt))
		.limit(200);

	const withHandle = logs.filter((row) => row.handle?.trim());
	if (withHandle.length === 0) return { entries: [], total: 0 };
	const shown = withHandle.slice(0, FRIENDS_VISIBLE);
	const shownIds = shown.map((row) => row.userId);

	const [reviews, badgeMaps] = await Promise.all([
		db
			.select({
				id: review.id,
				userId: review.userId,
				body: review.body,
				containsSpoilers: review.containsSpoilers,
			})
			.from(review)
			.where(
				and(
					eq(review.gameId, igdbId),
					inArray(review.userId, shownIds),
					isNull(review.removedAt),
					contentVisibilityWhere(viewerId, review.userId, review.visibility),
				),
			)
			.orderBy(desc(review.publishedAt)),
		fetchPatronAvatarBadgeMaps(shownIds),
	]);
	const latestReview = new Map<string, (typeof reviews)[number]>();
	for (const row of reviews) {
		if (!latestReview.has(row.userId)) latestReview.set(row.userId, row);
	}

	const entries: GameFriendPlay[] = shown.map((row) => {
		const own = latestReview.get(row.userId);
		const hours = row.gameHours == null ? null : Number(row.gameHours);
		return {
			userId: row.userId,
			handle: row.handle?.trim() ?? "",
			displayName: row.displayName ?? row.name,
			image: row.image,
			avatarIsAnimated: readAvatarIsAnimatedPref(row.preferences),
			...patronAvatarBadgeFields(row.userId, badgeMaps),
			status: row.gameStatus,
			hours: hours != null && Number.isFinite(hours) ? hours : null,
			rating: row.rating,
			liked: row.liked,
			playedAt: row.watchedAt.toISOString(),
			review: own
				? {
						id: own.id,
						excerpt: reviewExcerpt(own.body),
						containsSpoilers: own.containsSpoilers,
					}
				: null,
		};
	});
	return { entries, total: withHandle.length };
}
