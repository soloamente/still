import {
	type ContentVisibility,
	db,
	eventLog,
	log,
	movie,
	profile,
	tv,
} from "@still/db";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { makeId } from "./cuid";
import { ensureMovieCached } from "./ensure-movie-cached";
import { syncFavoritesListForUserTitle } from "./favorites-list-sync";
import { upsertPatronGameLogDb } from "./game-patron-library-db";
import { invalidateCommunityStatsForDiaryLog } from "./listing-community-stats-cache";
import {
	dedupeOnboardingTaste,
	type OnboardingTasteItem,
	onboardingShowcaseItems,
	onboardingTitleKey,
	planOnboardingTasteWrites,
} from "./onboarding-taste";
import { recomputeUserTasteSignature } from "./recompute-user-taste-signature";
import { recordProductEvent } from "./record-product-event";
import { ensureTvCached } from "./tv-cache";
import { syncWatchStreakForUser } from "./watch-streak-sync";
import { invalidateWatchlistTonightSocial } from "./watchlist-tonight-signals";

const ENSURE_CHUNK = 6;

async function forEachChunk<T>(
	items: readonly T[],
	run: (item: T) => Promise<unknown>,
): Promise<void> {
	for (let i = 0; i < items.length; i += ENSURE_CHUNK) {
		await Promise.allSettled(items.slice(i, i + ENSURE_CHUNK).map(run));
	}
}

function idsOfKind(
	items: readonly OnboardingTasteItem[],
	kind: OnboardingTasteItem["kind"],
): number[] {
	return items.filter((item) => item.kind === kind).map((item) => item.id);
}

/** Films and shows we hold a row for, after trying to fetch the missing ones. */
async function cachedScreenKeys(
	items: readonly OnboardingTasteItem[],
): Promise<Set<string>> {
	const movieIds = idsOfKind(items, "movie");
	const tvIds = idsOfKind(items, "tv");
	await forEachChunk(movieIds, ensureMovieCached);
	await forEachChunk(tvIds, ensureTvCached);
	const [movies, shows] = await Promise.all([
		movieIds.length
			? db
					.select({ id: movie.tmdbId })
					.from(movie)
					.where(inArray(movie.tmdbId, movieIds))
			: [],
		tvIds.length
			? db.select({ id: tv.tmdbId }).from(tv).where(inArray(tv.tmdbId, tvIds))
			: [],
	]);
	return new Set([
		...movies.map((row) => `movie:${row.id}`),
		...shows.map((row) => `tv:${row.id}`),
	]);
}

/** Newest diary log per film and per whole show, so a resend edits it. */
async function existingScreenLogs(
	userId: string,
	items: readonly OnboardingTasteItem[],
): Promise<Map<string, string>> {
	const movieIds = idsOfKind(items, "movie");
	const tvIds = idsOfKind(items, "tv");
	const titles = [
		movieIds.length ? inArray(log.movieId, movieIds) : undefined,
		tvIds.length
			? and(inArray(log.tvId, tvIds), eq(log.logScope, "show"))
			: undefined,
	].filter((clause) => clause !== undefined);
	if (titles.length === 0) return new Map();
	const rows = await db
		.select({ id: log.id, movieId: log.movieId, tvId: log.tvId })
		.from(log)
		.where(and(eq(log.userId, userId), isNull(log.removedAt), or(...titles)))
		.orderBy(desc(log.watchedAt));
	const byKey = new Map<string, string>();
	for (const row of rows) {
		const key = row.movieId != null ? `movie:${row.movieId}` : `tv:${row.tvId}`;
		if (!byKey.has(key)) byKey.set(key, row.id);
	}
	return byKey;
}

async function writeScreenLogs(input: {
	userId: string;
	items: readonly OnboardingTasteItem[];
	visibility: ContentVisibility;
	watchedAtByKey: ReadonlyMap<string, Date>;
}): Promise<OnboardingTasteItem[]> {
	const { userId, visibility, watchedAtByKey } = input;
	const cached = await cachedScreenKeys(input.items);
	const items = input.items.filter((item) =>
		cached.has(onboardingTitleKey(item)),
	);
	if (items.length === 0) return [];

	const { inserts, updates } = planOnboardingTasteWrites(
		items,
		await existingScreenLogs(userId, items),
	);
	if (inserts.length > 0) {
		const rows = inserts.map((item) => ({
			id: makeId("log"),
			userId,
			movieId: item.kind === "movie" ? item.id : null,
			tvId: item.kind === "tv" ? item.id : null,
			watchedAt: watchedAtByKey.get(onboardingTitleKey(item)) ?? new Date(),
			rating: item.rating,
			liked: item.liked,
			rewatch: false,
			watchVenue: "streaming" as const,
			logScope: "show" as const,
			visibility,
		}));
		await db.insert(log).values(rows);
		await db.insert(eventLog).values(
			rows.map((row) => ({
				id: makeId("evt"),
				userId,
				kind: "log.created" as const,
				payload: {
					logId: row.id,
					movieId: row.movieId ?? undefined,
					tvId: row.tvId ?? undefined,
					rating: row.rating,
					liked: row.liked,
				},
			})),
		);
		await db.execute(
			sql`UPDATE profile SET stats_cache = jsonb_set(COALESCE(stats_cache, '{}'), '{logCount}', to_jsonb(COALESCE((stats_cache->>'logCount')::int, 0) + ${rows.length}::int)) WHERE user_id = ${userId}`,
		);
	}
	await forEachChunk(updates, ({ logId, item }) =>
		db
			.update(log)
			.set({ rating: item.rating, liked: item.liked })
			.where(and(eq(log.id, logId), eq(log.userId, userId))),
	);
	// One at a time: each favorite takes the next place in the ranked list.
	for (const item of items) {
		if (!item.liked) continue;
		await syncFavoritesListForUserTitle({
			userId,
			movieId: item.kind === "movie" ? item.id : null,
			tvId: item.kind === "tv" ? item.id : null,
			liked: true,
		});
	}
	return items;
}

async function writeGameLogs(input: {
	userId: string;
	items: readonly OnboardingTasteItem[];
	visibility: ContentVisibility;
	watchedAtByKey: ReadonlyMap<string, Date>;
	ensureGame: (id: number) => Promise<unknown>;
}): Promise<OnboardingTasteItem[]> {
	const saved: OnboardingTasteItem[] = [];
	await forEachChunk(input.items, async (item) => {
		try {
			await input.ensureGame(item.id);
			await upsertPatronGameLogDb({
				userId: input.userId,
				gameId: item.id,
				rating: item.rating,
				gameStatus: "finished",
				watchedAt: input.watchedAtByKey.get(onboardingTitleKey(item)),
				visibility: input.visibility,
			});
			saved.push(item);
		} catch (err) {
			console.error("[onboarding] game rating not saved", item.id, err);
		}
	});
	return saved;
}

async function hasAnyLog(userId: string): Promise<boolean> {
	const rows = await db
		.select({ id: log.id })
		.from(log)
		.where(eq(log.userId, userId))
		.limit(1);
	return rows.length > 0;
}

async function fillEmptySpotlight(
	userId: string,
	items: readonly OnboardingTasteItem[],
): Promise<void> {
	const showcaseItems = onboardingShowcaseItems(items);
	if (showcaseItems.length === 0) return;
	const [row] = await db
		.select({ showcaseItems: profile.showcaseItems })
		.from(profile)
		.where(eq(profile.userId, userId))
		.limit(1);
	if (!row || (row.showcaseItems?.length ?? 0) > 0) return;
	await db
		.update(profile)
		.set({ showcaseItems })
		.where(eq(profile.userId, userId));
}

/**
 * Saves everything rated during onboarding in one go. Sending the same titles
 * again edits the logs it made, so a retry is safe.
 */
export async function saveOnboardingTaste(input: {
	userId: string;
	items: readonly OnboardingTasteItem[];
	visibility: ContentVisibility;
	ensureGame: (id: number) => Promise<unknown>;
}): Promise<{ saved: number; failed: number; headline: string | null }> {
	const { userId, visibility, ensureGame } = input;
	const items = dedupeOnboardingTaste(input.items);
	const now = Date.now();
	// A second apart, so the diary keeps the order the titles were rated in.
	const watchedAtByKey = new Map(
		items.map((item, index) => [
			onboardingTitleKey(item),
			new Date(now - (items.length - 1 - index) * 1000),
		]),
	);
	const hadLogs = await hasAnyLog(userId);
	const [screen, games] = await Promise.all([
		writeScreenLogs({
			userId,
			visibility,
			watchedAtByKey,
			items: items.filter((item) => item.kind !== "game"),
		}),
		writeGameLogs({
			userId,
			visibility,
			watchedAtByKey,
			ensureGame,
			items: items.filter((item) => item.kind === "game"),
		}),
	]);
	const saved = [...screen, ...games];
	if (saved.length > 0) {
		await fillEmptySpotlight(userId, saved);
		// Not on a resend, or after a diary import.
		if (!hadLogs) {
			void recordProductEvent(userId, "log.first_created", {
				source: "onboarding",
			});
		}
		void syncWatchStreakForUser(userId, new Date(now)).catch((err) => {
			console.error("[onboarding] watch streak sync failed", err);
		});
		for (const item of screen) {
			void invalidateCommunityStatsForDiaryLog({
				movieId: item.kind === "movie" ? item.id : null,
				tvId: item.kind === "tv" ? item.id : null,
			}).catch(() => {});
		}
		invalidateWatchlistTonightSocial(userId);
	}
	const taste = await recomputeUserTasteSignature(userId);
	return {
		saved: saved.length,
		failed: items.length - saved.length,
		headline: taste.headline?.trim() || null,
	};
}
