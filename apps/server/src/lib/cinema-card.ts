import { db, log } from "@still/db";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { contentVisibilityWhere } from "./content-visibility";

/** How many different films each cinema card level takes. */
export const CINEMA_CARD_LEVELS = [
	{ id: "ticket", films: 1 },
	{ id: "member", films: 10 },
	{ id: "premium", films: 50 },
	{ id: "deluxe", films: 150 },
	{ id: "black", films: 500 },
	{ id: "lifetime", films: 1000 },
] as const;

export type CinemaCardLevelId = (typeof CINEMA_CARD_LEVELS)[number]["id"];

export interface CinemaCardPayload {
	/** Different films in the diary. */
	films: number;
	levels: {
		id: CinemaCardLevelId;
		films: number;
		/** Watch date of the film that reached the level. */
		reachedAt: string | null;
	}[];
}

/** The film at one threshold: Postgres returns bigints and raw timestamps as text. */
export interface CinemaCardMilestoneRow {
	position: number | string;
	total: number | string;
	watchedAt: Date | string;
}

/** Raw SQL timestamps carry no zone; the column stores UTC. */
function toIso(value: Date | string): string {
	if (value instanceof Date) return value.toISOString();
	const hasZone = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value);
	return new Date(
		hasZone ? value : `${value.replace(" ", "T")}Z`,
	).toISOString();
}

export function buildCinemaCard(
	rows: readonly CinemaCardMilestoneRow[],
): CinemaCardPayload {
	const reachedAt = new Map(
		rows.map((row) => [Number(row.position), toIso(row.watchedAt)]),
	);
	return {
		films: Number(rows[0]?.total ?? 0),
		levels: CINEMA_CARD_LEVELS.map((level) => ({
			...level,
			reachedAt: reachedAt.get(level.films) ?? null,
		})),
	};
}

/**
 * Cinema card from the diary, in one query: films are numbered by first watch
 * and only the ones that reached a level come back. Counts what `viewerId` may see.
 */
export async function fetchCinemaCard(
	userId: string,
	viewerId: string | null,
): Promise<CinemaCardPayload> {
	const firstWatch = db
		.select({
			movieId: log.movieId,
			watchedAt: sql<string>`min(${log.watchedAt})`.as("first_watched_at"),
		})
		.from(log)
		.where(
			and(
				eq(log.userId, userId),
				isNull(log.removedAt),
				isNotNull(log.movieId),
				contentVisibilityWhere(viewerId, log.userId, log.visibility),
			),
		)
		.groupBy(log.movieId)
		.as("first_watch");
	const numbered = db
		.select({
			position:
				sql<string>`row_number() over (order by ${firstWatch.watchedAt}, ${firstWatch.movieId})`.as(
					"position",
				),
			total: sql<string>`count(*) over ()`.as("total"),
			watchedAt: sql<string>`${firstWatch.watchedAt}`.as("watched_at"),
		})
		.from(firstWatch)
		.as("numbered");
	const thresholds = sql.join(
		CINEMA_CARD_LEVELS.map((level) => sql`${level.films}`),
		sql`, `,
	);
	const rows = await db
		.select()
		.from(numbered)
		.where(sql`${numbered.position} in (${thresholds})`)
		.orderBy(numbered.position);
	return buildCinemaCard(rows);
}
