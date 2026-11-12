import { type ContentVisibility, db, game, gameWishlist, log } from "@still/db";
import type { GameLogStatus } from "@still/db/schema/activity";
import { and, eq, isNull, sql } from "drizzle-orm";
import { makeId } from "./cuid";
import { normalizeGameHours } from "./game-patron-library";

function assertGamePlatform(
	platform: string,
	allowed: readonly string[],
): void {
	if (!allowed.includes(platform)) {
		throw new Error("gamePlatform is not one of this game's platforms");
	}
}

/** Fields omitted on update leave the existing log row untouched. */
export type PatronGameLogUpsertInput = {
	userId: string;
	gameId: number;
	rating?: number | null;
	gameStatus?: GameLogStatus;
	gameHours?: number | null;
	gamePlatform?: string;
	watchedAt?: Date;
	/** On update, omitted keeps the stored visibility. */
	visibility?: ContentVisibility;
};

/** Production upsert — mirrors `applyPatronGameLog` against Postgres. */
export async function upsertPatronGameLogDb(
	input: PatronGameLogUpsertInput,
): Promise<{ logId: string; updated: boolean }> {
	const [gameRow] = await db
		.select({ platforms: game.platforms })
		.from(game)
		.where(eq(game.igdbId, input.gameId))
		.limit(1);
	if (!gameRow) throw new Error("Game not found");

	const [existing] = await db
		.select({
			id: log.id,
			rating: log.rating,
			gameStatus: log.gameStatus,
			gameHours: log.gameHours,
			gamePlatform: log.gamePlatform,
			watchedAt: log.watchedAt,
			visibility: log.visibility,
		})
		.from(log)
		.where(
			and(
				eq(log.userId, input.userId),
				eq(log.gameId, input.gameId),
				isNull(log.removedAt),
			),
		)
		.limit(1);

	if (existing) {
		const gamePlatform =
			input.gamePlatform?.trim() ?? existing.gamePlatform ?? "";
		if (input.gamePlatform) {
			assertGamePlatform(gamePlatform, gameRow.platforms ?? []);
		}
		const hours =
			input.gameHours !== undefined
				? normalizeGameHours(input.gameHours ?? undefined)
				: existing.gameHours;
		const watchedAt = input.watchedAt ?? existing.watchedAt ?? new Date();
		await db
			.update(log)
			.set({
				rating: input.rating !== undefined ? input.rating : existing.rating,
				gameStatus:
					input.gameStatus ??
					existing.gameStatus ??
					("playing" as GameLogStatus),
				gameHours: hours,
				gamePlatform,
				watchedAt,
				visibility: input.visibility ?? existing.visibility,
				watchVenue: null,
			})
			.where(eq(log.id, existing.id));
		await db
			.delete(gameWishlist)
			.where(
				and(
					eq(gameWishlist.userId, input.userId),
					eq(gameWishlist.gameId, input.gameId),
				),
			);
		return { logId: existing.id, updated: true };
	}

	const defaultPlatform = input.gamePlatform?.trim() ?? gameRow.platforms?.[0];
	const gameStatus = input.gameStatus ?? "playing";
	if (!defaultPlatform) {
		throw new Error("gamePlatform is not one of this game's platforms");
	}
	assertGamePlatform(defaultPlatform, gameRow.platforms ?? []);

	const watchedAt = input.watchedAt ?? new Date();
	if (!input.visibility) {
		throw new Error("visibility is required when creating a game log");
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
		rating: input.rating ?? null,
		gameStatus,
		gameHours: normalizeGameHours(input.gameHours ?? undefined),
		gamePlatform: defaultPlatform,
		watchedAt,
		visibility: input.visibility,
		watchVenue: null,
	});
	await db
		.delete(gameWishlist)
		.where(
			and(
				eq(gameWishlist.userId, input.userId),
				eq(gameWishlist.gameId, input.gameId),
			),
		);
	return { logId, updated: false };
}

export async function insertPatronGameWishlistState(input: {
	userId: string;
	gameId: number;
}): Promise<{ inserted: boolean }> {
	// One statement: skip insert when a current game log already exists (race-safe).
	const result = await db.execute<{ game_id: number }>(sql`
		INSERT INTO game_wishlist (user_id, game_id)
		SELECT ${input.userId}, ${input.gameId}
		WHERE NOT EXISTS (
			SELECT 1 FROM log
			WHERE user_id = ${input.userId}
				AND game_id = ${input.gameId}
				AND removed_at IS NULL
		)
		ON CONFLICT DO NOTHING
		RETURNING game_id
	`);
	const rows = Array.isArray(result.rows) ? result.rows : [];
	return { inserted: rows.length > 0 };
}
