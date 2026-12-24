import { db, list, log, review, user } from "@still/db";
import { and, count, gte, isNull, sql } from "drizzle-orm";

import { trafficDateKeys } from "./site-traffic";

export interface SiteActivityDay {
	date: string;
	signups: number;
	logs: number;
	reviews: number;
	activePatrons: number;
}

export interface SiteActivityStats {
	days: SiteActivityDay[];
	totals: { users: number; logs: number; reviews: number; lists: number };
}

type DayCountRow = { day: string; c: number };

function byDay(rows: DayCountRow[]): Map<string, number> {
	return new Map(rows.map((row) => [String(row.day), Number(row.c) || 0]));
}

/**
 * Postgres-side activity for the staff dashboard: per UTC day sign-ups, diary
 * logs, published reviews and distinct patrons who logged, plus all-time
 * totals. Grouped counts over indexed timestamps, staff-only.
 */
export async function fetchSiteActivityStats(
	days: number,
	now: Date = new Date(),
): Promise<SiteActivityStats> {
	const dates = trafficDateKeys(days, now);
	const since = new Date(`${dates[0]}T00:00:00.000Z`);
	const logDay = sql<string>`to_char(${log.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
	const reviewDay = sql<string>`to_char(${review.publishedAt} at time zone 'UTC', 'YYYY-MM-DD')`;
	const userDay = sql<string>`to_char(${user.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;

	const [signupRows, logRows, reviewRows, [users], [logs], [reviews], [lists]] =
		await Promise.all([
			db
				.select({ day: userDay, c: count() })
				.from(user)
				.where(gte(user.createdAt, since))
				.groupBy(userDay),
			db
				.select({
					day: logDay,
					c: count(),
					active: sql<number>`count(distinct ${log.userId})::int`,
				})
				.from(log)
				.where(and(gte(log.createdAt, since), isNull(log.removedAt)))
				.groupBy(logDay),
			db
				.select({ day: reviewDay, c: count() })
				.from(review)
				.where(and(gte(review.publishedAt, since), isNull(review.removedAt)))
				.groupBy(reviewDay),
			db.select({ c: count() }).from(user),
			db.select({ c: count() }).from(log).where(isNull(log.removedAt)),
			db.select({ c: count() }).from(review).where(isNull(review.removedAt)),
			db.select({ c: count() }).from(list).where(isNull(list.removedAt)),
		]);

	const signups = byDay(signupRows);
	const logCounts = byDay(logRows);
	const active = new Map(
		logRows.map((row) => [String(row.day), Number(row.active) || 0]),
	);
	const reviewCounts = byDay(reviewRows);

	return {
		days: dates.map((date) => ({
			date,
			signups: signups.get(date) ?? 0,
			logs: logCounts.get(date) ?? 0,
			reviews: reviewCounts.get(date) ?? 0,
			activePatrons: active.get(date) ?? 0,
		})),
		totals: {
			users: Number(users?.c) || 0,
			logs: Number(logs?.c) || 0,
			reviews: Number(reviews?.c) || 0,
			lists: Number(lists?.c) || 0,
		},
	};
}
