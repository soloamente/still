import { type ContentVisibility, db, game, gameWishlist, log } from "@still/db";
import type { GameLogStatus } from "@still/db/schema/activity";
import { and, eq, isNull } from "drizzle-orm";
import { makeId } from "./cuid";
import { nextLibraryState } from "./game-library";
import { normalizeGameHours } from "./game-patron-library";

function assertGamePlatform(
	platform: string,
	allowed: readonly string[],
): void {
	if (!allowed.includes(platform)) {
		throw new Error("gamePlatform is not one of this game's platforms");
	}
}

/** Production upsert — mirrors `applyPatronGameLog` against Postgres. */
export async function upsertPatronGameLogDb(input: {
	userId: string;
	gameId: number;
	rating?: number | null;
	gameStatus: GameLogStatus;
	gameHours?: number | null;
	gamePlatform: string;
	watchedAt?: Date;
	visibility: ContentVisibility;
}): Promise<{ logId: string; updated: boolean }> {
	const [gameRow] = await db
		.select({ platforms: game.platforms })
		.from(game)
		.where(eq(game.igdbId, input.gameId))
		.limit(1);
	if (!gameRow) throw new Error("Game not found");
	assertGamePlatform(input.gamePlatform, gameRow.platforms ?? []);

	const watchedAt = input.watchedAt ?? new Date();
	const hours = normalizeGameHours(input.gameHours ?? undefined);

	const [existing] = await db
		.select({ id: log.id })
		.from(log)
		.where(
			and(
				eq(log.userId, input.userId),
				eq(log.gameId, input.gameId),
				isNull(log.removedAt),
			),
		)
		.limit(1);

	const [wishlistRow] = await db
		.select({ gameId: gameWishlist.gameId })
		.from(gameWishlist)
		.where(
			and(
				eq(gameWishlist.userId, input.userId),
				eq(gameWishlist.gameId, input.gameId),
			),
		)
		.limit(1);

	const state = {
		hasLog: existing != null,
		hasWishlist: wishlistRow != null,
	};
	const next = nextLibraryState("log", state);
	if (!next.hasWishlist && state.hasWishlist) {
		await db
			.delete(gameWishlist)
			.where(
				and(
					eq(gameWishlist.userId, input.userId),
					eq(gameWishlist.gameId, input.gameId),
				),
			);
	}

	const values = {
		rating: input.rating ?? null,
		gameStatus: input.gameStatus,
		gameHours: hours,
		gamePlatform: input.gamePlatform,
		watchedAt,
		visibility: input.visibility,
		watchVenue: null,
	};

	if (existing) {
		await db.update(log).set(values).where(eq(log.id, existing.id));
		return { logId: existing.id, updated: true };
	}

	const logId = makeId("log");
	await db.insert(log).values({
		id: logId,
		userId: input.userId,
		gameId: input.gameId,
		movieId: null,
		tvId: null,
		liked: false,
		rewatch: false,
		...values,
	});
	return { logId, updated: false };
}

export async function insertPatronGameWishlistState(input: {
	userId: string;
	gameId: number;
}): Promise<{ inserted: boolean }> {
	const [existingLog] = await db
		.select({ id: log.id })
		.from(log)
		.where(
			and(
				eq(log.userId, input.userId),
				eq(log.gameId, input.gameId),
				isNull(log.removedAt),
			),
		)
		.limit(1);
	const [existingWishlist] = await db
		.select({ gameId: gameWishlist.gameId })
		.from(gameWishlist)
		.where(
			and(
				eq(gameWishlist.userId, input.userId),
				eq(gameWishlist.gameId, input.gameId),
			),
		)
		.limit(1);

	const next = nextLibraryState("wishlist", {
		hasLog: existingLog != null,
		hasWishlist: existingWishlist != null,
	});
	if (!next.hasWishlist) return { inserted: false };

	await db
		.insert(gameWishlist)
		.values({ userId: input.userId, gameId: input.gameId })
		.onConflictDoNothing();
	return { inserted: true };
}
