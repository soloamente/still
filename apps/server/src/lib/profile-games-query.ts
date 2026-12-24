/**
 * Profile **Games** category — the patron's game logs (one per game), viewer-scoped.
 * Parsing helpers are pure so they stay unit-testable without a DB.
 */

import { db, game, log } from "@still/db";
import { and, asc, count, desc, eq, isNotNull, isNull } from "drizzle-orm";

import { contentVisibilityWhere } from "./content-visibility";
import type { GameLogStatus } from "./game-library";

export type ProfileGamesOrder = "latest" | "earliest" | "title";
export type ProfileGamesStatus = GameLogStatus | "all";

export const PROFILE_GAMES_DEFAULT_LIMIT = 36;
export const PROFILE_GAMES_MAX_LIMIT = 72;

export function parseProfileGamesOrder(
	raw: string | undefined,
): ProfileGamesOrder {
	if (raw === "earliest" || raw === "title") return raw;
	return "latest";
}

export function parseProfileGamesStatus(
	raw: string | undefined,
): ProfileGamesStatus {
	if (raw === "playing" || raw === "finished" || raw === "dropped") return raw;
	return "all";
}

export function parseProfileGamesPage(raw: string | undefined): number {
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 1) return 1;
	return Math.floor(n);
}

export function parseProfileGamesLimit(raw: string | undefined): number {
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 1) return PROFILE_GAMES_DEFAULT_LIMIT;
	return Math.min(Math.floor(n), PROFILE_GAMES_MAX_LIMIT);
}

export function profileGamesTotalPages(total: number, limit: number): number {
	if (total <= 0) return 0;
	return Math.max(1, Math.ceil(total / limit));
}

export type ProfileGameLogRow = {
	log: {
		id: string;
		watchedAt: Date;
		rating: number | null;
		gameStatus: GameLogStatus | null;
		gameHours: string | null;
		gamePlatform: string | null;
	};
	game: { igdbId: number; title: string; coverUrl: string | null };
};

function profileGameLogsWhere(opts: {
	userId: string;
	viewerId: string | null;
	status: ProfileGamesStatus;
}) {
	return and(
		eq(log.userId, opts.userId),
		isNull(log.removedAt),
		isNotNull(log.gameId),
		contentVisibilityWhere(opts.viewerId, log.userId, log.visibility),
		opts.status === "all" ? undefined : eq(log.gameStatus, opts.status),
	);
}

/** One page of the patron's game logs, newest first unless `order` says otherwise. */
export async function fetchProfileGameLogsPage(opts: {
	userId: string;
	viewerId: string | null;
	order: ProfileGamesOrder;
	status: ProfileGamesStatus;
	page: number;
	limit: number;
}): Promise<{ results: ProfileGameLogRow[]; total: number }> {
	const where = profileGameLogsWhere(opts);
	const orderBy =
		opts.order === "earliest"
			? [asc(log.watchedAt), asc(log.createdAt), asc(log.id)]
			: opts.order === "title"
				? [asc(game.title), desc(log.watchedAt), desc(log.id)]
				: [desc(log.watchedAt), desc(log.createdAt), desc(log.id)];

	const [rows, totalRow] = await Promise.all([
		db
			.select({
				id: log.id,
				watchedAt: log.watchedAt,
				rating: log.rating,
				gameStatus: log.gameStatus,
				gameHours: log.gameHours,
				gamePlatform: log.gamePlatform,
				igdbId: game.igdbId,
				title: game.title,
				coverUrl: game.coverUrl,
			})
			.from(log)
			.innerJoin(game, eq(log.gameId, game.igdbId))
			.where(where)
			.orderBy(...orderBy)
			.limit(opts.limit)
			.offset((opts.page - 1) * opts.limit),
		db
			.select({ total: count() })
			.from(log)
			.innerJoin(game, eq(log.gameId, game.igdbId))
			.where(where),
	]);

	return {
		results: rows.map((r) => ({
			log: {
				id: r.id,
				watchedAt: r.watchedAt,
				rating: r.rating,
				gameStatus: r.gameStatus,
				gameHours: r.gameHours,
				gamePlatform: r.gamePlatform,
			},
			game: { igdbId: r.igdbId, title: r.title, coverUrl: r.coverUrl },
		})),
		total: Number(totalRow[0]?.total ?? 0),
	};
}

/** Cheap count for the Games category chrome. */
export async function fetchProfileGameLogsCount(
	userId: string,
	viewerId: string | null,
): Promise<number> {
	const [row] = await db
		.select({ total: count() })
		.from(log)
		.where(profileGameLogsWhere({ userId, viewerId, status: "all" }));
	return Number(row?.total ?? 0);
}
