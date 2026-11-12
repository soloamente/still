import { type ContentVisibility, db, profile, review } from "@still/db";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { makeId } from "./cuid";
import { detectReviewLanguage } from "./detect-review-language";
import { manualSteamReviewPublishPlan } from "./game-review-route";
import { mapOwnSteamReview, type SteamReviewsPage } from "./game-steam-map";

export async function loadStoredSteamRecommendationIds(): Promise<string[]> {
	const rows = await db
		.select({ steamRecommendationId: review.steamRecommendationId })
		.from(review)
		.where(isNotNull(review.steamRecommendationId));
	return rows
		.map((row) => row.steamRecommendationId)
		.filter((id): id is string => id != null);
}

export async function findReviewBySteamRecommendationId(
	recommendationId: string,
): Promise<{ id: string; steamSync: boolean; body: string } | null> {
	const [row] = await db
		.select({
			id: review.id,
			steamSync: review.steamSync,
			body: review.body,
		})
		.from(review)
		.where(eq(review.steamRecommendationId, recommendationId))
		.limit(1);
	return row ?? null;
}

export async function insertGameReviewFromSteam(input: {
	userId: string;
	gameId: number;
	body: string;
	recommendationId: string;
	steamSync: boolean;
	visibility?: ContentVisibility;
}): Promise<string> {
	let visibility = input.visibility ?? null;
	if (!visibility) {
		const [own] = await db
			.select({ d: profile.defaultVisibility })
			.from(profile)
			.where(eq(profile.userId, input.userId))
			.limit(1);
		visibility = own?.d ?? "public";
	}
	const id = makeId("rev");
	const bodyText = input.body.trim();
	await db.insert(review).values({
		id,
		userId: input.userId,
		gameId: input.gameId,
		movieId: null,
		body: bodyText,
		sourceLanguage: detectReviewLanguage(bodyText),
		visibility,
		steamRecommendationId: input.recommendationId,
		steamSync: input.steamSync,
	});
	return id;
}

export function mapPatronSteamReview(
	reviews: SteamReviewsPage,
	steamId: string,
) {
	return mapOwnSteamReview(reviews, steamId);
}

export async function planManualSteamReviewPublish(
	mapped: ReturnType<typeof mapOwnSteamReview>,
) {
	if (!mapped) return null;
	const existing = await findReviewBySteamRecommendationId(
		mapped.recommendationId,
	);
	return manualSteamReviewPublishPlan({
		mapped,
		existing,
	});
}

export async function listGameReviewsForGame(
	gameId: number,
	limit = 24,
): Promise<
	Array<{
		id: string;
		body: string;
		steamSync: boolean;
		userId: string;
	}>
> {
	return db
		.select({
			id: review.id,
			body: review.body,
			steamSync: review.steamSync,
			userId: review.userId,
		})
		.from(review)
		.where(and(eq(review.gameId, gameId), isNull(review.removedAt)))
		.limit(limit);
}
