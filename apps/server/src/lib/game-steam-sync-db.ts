import {
	db,
	game,
	gameWishlist,
	log,
	patronSteamConnection,
	patronSteamLibrary,
	patronSteamWishlistSeen,
} from "@still/db";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
	buildSteamSyncSummary,
	planSteamWishlistImport,
	type SteamSyncSummary,
	steamAppIdsToResolve,
} from "./game-steam-sync";
import {
	fetchSteamOwnedGames,
	fetchSteamWishlist,
	type SteamOwnedGame,
} from "./game-steam-web-api";

const LIBRARY_UPSERT_CHUNK = 500;

/** Map Steam app ids to cached IGDB games, fetching missing ones from IGDB. */
export type ResolveSteamAppGames = (
	appIds: readonly number[],
) => Promise<Map<number, number>>;

/** Cached `game` rows by Steam app id (no IGDB calls). */
export async function cachedGamesForSteamApps(
	appIds: readonly number[],
): Promise<Map<number, number>> {
	const map = new Map<number, number>();
	if (appIds.length === 0) return map;
	const rows = await db
		.select({ igdbId: game.igdbId, steamAppId: game.steamAppId })
		.from(game)
		.where(inArray(game.steamAppId, [...appIds]));
	for (const row of rows) {
		if (row.steamAppId != null && !map.has(row.steamAppId)) {
			map.set(row.steamAppId, row.igdbId);
		}
	}
	return map;
}

async function loadSeenAppIds(userId: string): Promise<Set<number>> {
	const rows = await db
		.select({ steamAppId: patronSteamWishlistSeen.steamAppId })
		.from(patronSteamWishlistSeen)
		.where(eq(patronSteamWishlistSeen.userId, userId));
	return new Set(rows.map((row) => row.steamAppId));
}

async function loadPatronGameSets(
	userId: string,
	gameIds: readonly number[],
): Promise<{ logged: Set<number>; wishlisted: Set<number> }> {
	if (gameIds.length === 0) return { logged: new Set(), wishlisted: new Set() };
	const ids = [...gameIds];
	const [logRows, wishRows] = await Promise.all([
		db
			.select({ gameId: log.gameId })
			.from(log)
			.where(
				and(
					eq(log.userId, userId),
					inArray(log.gameId, ids),
					isNull(log.removedAt),
				),
			),
		db
			.select({ gameId: gameWishlist.gameId })
			.from(gameWishlist)
			.where(
				and(eq(gameWishlist.userId, userId), inArray(gameWishlist.gameId, ids)),
			),
	]);
	return {
		logged: new Set(
			logRows.map((row) => row.gameId).filter((id): id is number => id != null),
		),
		wishlisted: new Set(wishRows.map((row) => row.gameId)),
	};
}

async function saveSteamLibrary(
	userId: string,
	games: readonly SteamOwnedGame[],
	now: Date,
): Promise<void> {
	for (let i = 0; i < games.length; i += LIBRARY_UPSERT_CHUNK) {
		const chunk = games.slice(i, i + LIBRARY_UPSERT_CHUNK);
		await db
			.insert(patronSteamLibrary)
			.values(
				chunk.map((entry) => ({
					userId,
					steamAppId: entry.appId,
					playtimeMinutes: entry.playtimeMinutes,
					lastPlayedAt: entry.lastPlayedAt,
					syncedAt: now,
				})),
			)
			.onConflictDoUpdate({
				target: [patronSteamLibrary.userId, patronSteamLibrary.steamAppId],
				set: {
					playtimeMinutes: sql`excluded.playtime_minutes`,
					lastPlayedAt: sql`excluded.last_played_at`,
					syncedAt: sql`excluded.synced_at`,
				},
			});
	}
}

/**
 * One Steam sync for a connected patron: wishlist → Sense wishlist (additive,
 * never re-adding a removed game) and owned games → `patron_steam_library`.
 * Sequential writes — `neon-http` has no transactions.
 */
export async function runSteamSyncForPatron(input: {
	userId: string;
	steamId: string;
	resolveAppGames: ResolveSteamAppGames;
	now?: Date;
}): Promise<SteamSyncSummary> {
	const now = input.now ?? new Date();
	const [wishlist, library] = await Promise.all([
		fetchSteamWishlist(input.steamId),
		fetchSteamOwnedGames(input.steamId),
	]);

	let plan: ReturnType<typeof planSteamWishlistImport> | null = null;
	let insertedCount = 0;

	if (wishlist.kind === "ok" && wishlist.items.length > 0) {
		const seenAppIds = await loadSeenAppIds(input.userId);
		const lookupIds = steamAppIdsToResolve({
			wishlist: wishlist.items,
			seenAppIds,
		});
		const appToGame = await input.resolveAppGames(lookupIds);
		const { logged, wishlisted } = await loadPatronGameSets(input.userId, [
			...new Set(appToGame.values()),
		]);
		plan = planSteamWishlistImport({
			wishlist: wishlist.items,
			appToGame,
			seenAppIds,
			loggedGameIds: logged,
			wishlistedGameIds: wishlisted,
			now,
		});
		if (plan.toInsert.length > 0) {
			const inserted = await db
				.insert(gameWishlist)
				.values(
					plan.toInsert.map((row) => ({
						userId: input.userId,
						gameId: row.gameId,
						addedAt: row.addedAt,
					})),
				)
				.onConflictDoNothing()
				.returning({ gameId: gameWishlist.gameId });
			insertedCount = inserted.length;
		}
		if (plan.newlySeenAppIds.length > 0) {
			await db
				.insert(patronSteamWishlistSeen)
				.values(
					plan.newlySeenAppIds.map((steamAppId) => ({
						userId: input.userId,
						steamAppId,
						seenAt: now,
					})),
				)
				.onConflictDoNothing();
		}
	}

	if (library.kind === "ok") {
		await saveSteamLibrary(input.userId, library.items, now);
	}

	const summary = buildSteamSyncSummary({
		wishlist,
		library,
		plan,
		insertedCount,
	});
	await db
		.update(patronSteamConnection)
		.set({ lastSyncedAt: now, lastSyncSummary: summary })
		.where(eq(patronSteamConnection.userId, input.userId));
	return summary;
}

/**
 * Removes a patron's Steam link and the Steam data synced from it (library +
 * wishlist-seen markers). Diary logs and reviews stay. Neon http has no
 * transactions, so deletes run in order with the connection last: a partial
 * failure leaves the link in place and the disconnect can be retried.
 * Returns whether a connection row was deleted.
 */
export async function disconnectSteamForUser(userId: string): Promise<boolean> {
	await db
		.delete(patronSteamLibrary)
		.where(eq(patronSteamLibrary.userId, userId));
	await db
		.delete(patronSteamWishlistSeen)
		.where(eq(patronSteamWishlistSeen.userId, userId));
	const rows = await db
		.delete(patronSteamConnection)
		.where(eq(patronSteamConnection.userId, userId))
		.returning({ userId: patronSteamConnection.userId });
	return rows.length > 0;
}
