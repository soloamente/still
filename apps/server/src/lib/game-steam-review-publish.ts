import { type ContentVisibility, db, profile, review } from "@still/db";
import { and, eq, isNull } from "drizzle-orm";
import { makeId } from "./cuid";
import { detectReviewLanguage } from "./detect-review-language";
import {
	manualSteamReviewPublishPlan,
	reviewPatchWhenSteamReviewMissing,
} from "./game-review-route";
import { mapOwnSteamReview, type SteamReviewsPage } from "./game-steam-map";

const STEAM_REVIEW_MISSED_NOTE = "Steam review was not brought over";

/** Patron's synced review for one game (if any) — used when Steam drops the review. */
export async function findSyncedGameReviewForPatron(input: {
	userId: string;
	gameId: number;
}): Promise<{ id: string; steamSync: boolean; body: string } | null> {
	const [row] = await db
		.select({
			id: review.id,
			steamSync: review.steamSync,
			body: review.body,
		})
		.from(review)
		.where(
			and(
				eq(review.userId, input.userId),
				eq(review.gameId, input.gameId),
				eq(review.steamSync, true),
				isNull(review.removedAt),
			),
		)
		.limit(1);
	return row ?? null;
}

export async function applySteamReviewDeletionForPatronGame(input: {
	userId: string;
	gameId: number;
}): Promise<boolean> {
	const existing = await findSyncedGameReviewForPatron(input);
	if (!existing) return false;
	const patch = reviewPatchWhenSteamReviewMissing();
	await db
		.update(review)
		.set({ steamSync: patch.steamSync })
		.where(eq(review.id, existing.id));
	return true;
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

/** Store or refresh the patron's Steam review — never flips `steamSync` on an existing row to false. */
export async function upsertPatronGameReviewFromSteam(input: {
	userId: string;
	gameId: number;
	mapped: { recommendationId: string; body: string };
	visibility?: ContentVisibility;
}): Promise<{ inserted: boolean; updatedBody: boolean }> {
	const existing = await findReviewBySteamRecommendationId(
		input.mapped.recommendationId,
	);
	if (existing) {
		if (!existing.steamSync) {
			return { inserted: false, updatedBody: false };
		}
		const bodyText = input.mapped.body.trim();
		await db
			.update(review)
			.set({
				body: bodyText,
				sourceLanguage: detectReviewLanguage(bodyText),
			})
			.where(eq(review.id, existing.id));
		return { inserted: false, updatedBody: true };
	}
	await insertGameReviewFromSteam({
		userId: input.userId,
		gameId: input.gameId,
		body: input.mapped.body,
		recommendationId: input.mapped.recommendationId,
		steamSync: true,
		visibility: input.visibility,
	});
	return { inserted: true, updatedBody: false };
}

/**
 * When `publishReviewOnLog` is on, fetch the patron's own Steam text server-side
 * and upsert it. Throws from `fetchMappedReview` yield the missed-review note.
 */
export async function publishSteamReviewAfterGameLog(input: {
	userId: string;
	gameId: number;
	publishReviewOnLog: boolean;
	visibility: ContentVisibility;
	fetchMappedReview: () => Promise<{
		recommendationId: string;
		body: string;
	} | null>;
}): Promise<{ note: string | null }> {
	if (!input.publishReviewOnLog) {
		return { note: null };
	}
	let mapped: { recommendationId: string; body: string } | null;
	try {
		mapped = await input.fetchMappedReview();
	} catch {
		return { note: STEAM_REVIEW_MISSED_NOTE };
	}
	if (!mapped) {
		await applySteamReviewDeletionForPatronGame({
			userId: input.userId,
			gameId: input.gameId,
		});
		return { note: null };
	}
	await upsertPatronGameReviewFromSteam({
		userId: input.userId,
		gameId: input.gameId,
		mapped,
		visibility: input.visibility,
	});
	return { note: null };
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
