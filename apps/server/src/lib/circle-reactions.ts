import { db, follow, log, profile, user } from "@still/db";
import { and, desc, eq, isNull } from "drizzle-orm";

import { contentVisibilityWhere } from "./content-visibility";
import { readAvatarIsAnimatedPref } from "./profile-media";
import { resolveTvTitleScore } from "./tv-title-score";

export type CircleMedia = "movie" | "tv" | "game";

/** How far a followed patron got with a title. */
export type CircleProgress = "finished" | "started" | "dropped";

/** What one followed patron did with a title, and what they thought of it. */
export type CircleReaction = {
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	/** Stored tenths, 0 to 100. */
	rating: number | null;
	liked: boolean;
	progress: CircleProgress;
};

export type CircleReactionRow = {
	userId: string;
	rating: number | null;
	liked: boolean;
	gameStatus: string | null;
	logScope: string | null;
	seasonNumber: number | null;
	name: string;
	image: string | null;
	handle: string | null;
	displayName: string | null;
	preferences: Record<string, unknown> | null;
};

const MAX_ROWS = 400;

function progressOf(
	media: CircleMedia,
	rows: readonly CircleReactionRow[],
): CircleProgress {
	if (media === "movie") return "finished";
	if (media === "tv") {
		// Only episodes or a season logged: they are partway through the show.
		return rows.some((row) => row.logScope == null || row.logScope === "show")
			? "finished"
			: "started";
	}
	const status = rows[0]?.gameStatus;
	if (status === "dropped") return "dropped";
	return status === "playing" ? "started" : "finished";
}

/**
 * One reaction per followed patron, from their logs newest first. An unrated
 * rewatch never hides the score they gave before. Scores come first, highest on
 * top, then favourites, then plain logs.
 */
export function buildCircleReactions(
	rows: readonly CircleReactionRow[],
	media: CircleMedia,
	viewerId: string,
): CircleReaction[] {
	const byUser = new Map<string, CircleReactionRow[]>();
	for (const row of rows) {
		if (row.userId === viewerId || !row.handle?.trim()) continue;
		byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);
	}

	const reactions = [...byUser.values()].flatMap((theirs): CircleReaction[] => {
		const [latest] = theirs;
		if (!latest?.handle) return [];
		return [
			{
				userId: latest.userId,
				handle: latest.handle,
				displayName: latest.displayName ?? latest.name,
				image: latest.image,
				avatarIsAnimated: readAvatarIsAnimatedPref(latest.preferences),
				rating:
					media === "tv"
						? resolveTvTitleScore(theirs)
						: (theirs.find((row) => row.rating != null)?.rating ?? null),
				liked: theirs.some((row) => row.liked),
				progress: progressOf(media, theirs),
			},
		];
	});

	return reactions.sort(
		(a, b) =>
			(b.rating ?? -1) - (a.rating ?? -1) || Number(b.liked) - Number(a.liked),
	);
}

/** People the viewer follows who logged this title, as far as the viewer may see. */
export async function fetchCircleReactions(
	viewerId: string,
	media: CircleMedia,
	id: number,
): Promise<CircleReaction[]> {
	const titleColumn = {
		movie: log.movieId,
		tv: log.tvId,
		game: log.gameId,
	}[media];

	const rows = await db
		.select({
			userId: log.userId,
			rating: log.rating,
			liked: log.liked,
			gameStatus: log.gameStatus,
			logScope: log.logScope,
			seasonNumber: log.seasonNumber,
			name: user.name,
			image: user.image,
			handle: profile.handle,
			displayName: profile.displayName,
			preferences: profile.preferences,
		})
		.from(log)
		.innerJoin(
			follow,
			and(eq(follow.followingId, log.userId), eq(follow.followerId, viewerId)),
		)
		.innerJoin(user, eq(user.id, log.userId))
		.innerJoin(profile, eq(profile.userId, log.userId))
		.where(
			and(
				eq(titleColumn, id),
				isNull(log.removedAt),
				contentVisibilityWhere(viewerId, log.userId, log.visibility),
			),
		)
		.orderBy(desc(log.watchedAt), desc(log.createdAt))
		.limit(MAX_ROWS);

	return buildCircleReactions(rows, media, viewerId);
}
