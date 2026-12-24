import type { StaffRole } from "@still/auth/permissions";
import type { PlanTierId } from "@still/plans";

import type { DiaryMetalTier } from "./diary-metal-tier";
import {
	celebratedMonthKeyFromWindow,
	celebratedMonthLabel,
	normalizeLeaderboardTimeZone,
	resolvePreviousCalendarMonthWindow,
} from "./leaderboard-period";
import { fetchLeaderboard, type LeaderboardEntry } from "./leaderboard-query";
import {
	fetchMembersLeaderboard,
	type MembersLeaderboardEntry,
} from "./members-leaderboard-query";

export type MonthRecapCategoryId =
	| "films"
	| "tv"
	| "episodes"
	| "games"
	| "reviews";

export type MonthRecapEntry = {
	rank: number;
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	diaryMetalTier: DiaryMetalTier | null;
	planTier: PlanTierId;
	staffRole: StaffRole | null;
	count: number;
};

export type MonthRecapCategory = {
	id: MonthRecapCategoryId;
	title: string;
	entries: MonthRecapEntry[];
};

export type MonthRecapPayload = {
	monthKey: string;
	monthLabel: string;
	tz: string;
	window: { start: string; end: string };
	categories: MonthRecapCategory[];
};

type MonthRecapCategoryInput = {
	id: MonthRecapCategoryId;
	title: string;
	entries: MonthRecapEntry[];
};

/**
 * Keep patrons who actually logged something (Community ranks list everyone,
 * 0 included). When that leaves an even board, add the next patron at 0 so the
 * podium has an odd number of columns and 1st sits in the middle. Categories
 * with nobody active are dropped — the recap skips those cards.
 */
export function buildMonthRecapCategories(
	inputs: MonthRecapCategoryInput[],
): MonthRecapCategory[] {
	return inputs
		.map(({ id, title, entries }) => {
			const ordered = [...entries].sort((a, b) => a.rank - b.rank);
			const active = ordered.filter((entry) => entry.count > 0);
			const firstIdle = ordered.find((entry) => entry.count <= 0);
			const balanced =
				active.length > 0 && active.length % 2 === 0 && firstIdle
					? [...active, firstIdle]
					: active;
			return { id, title, entries: balanced };
		})
		.filter((category) => category.entries.length > 0);
}

function mapLeaderboardEntries(
	entries: LeaderboardEntry[] | MembersLeaderboardEntry[],
): MonthRecapEntry[] {
	return entries.map((entry) => ({
		rank: entry.rank,
		userId: entry.userId,
		handle: entry.handle,
		displayName: entry.displayName,
		image: entry.image,
		avatarIsAnimated: entry.avatarIsAnimated,
		diaryMetalTier: entry.diaryMetalTier,
		planTier: entry.planTier,
		staffRole: entry.staffRole,
		count: entry.count,
	}));
}

/** Bar podium on each recap card: #1 centered, then 2nd/3rd… fanning out. */
const MONTH_RECAP_TOP_N = 9;

/**
 * Global winners for the calendar month before `now` in the patron timezone.
 */
export async function fetchMonthRecap(opts: {
	tz: string | undefined;
	viewerId: string | null;
	now?: Date;
}): Promise<MonthRecapPayload> {
	const tz = normalizeLeaderboardTimeZone(opts.tz);
	const { start, end } = resolvePreviousCalendarMonthWindow(tz, opts.now);
	const monthKey = celebratedMonthKeyFromWindow(start, tz);
	const monthLabel = celebratedMonthLabel(monthKey);
	const window = { start, end };
	const fetchBase = {
		period: "month" as const,
		tz,
		viewerId: opts.viewerId,
		window,
		limit: MONTH_RECAP_TOP_N,
		now: opts.now,
	};

	const [films, tv, episodes, games, reviews] = await Promise.all([
		fetchLeaderboard({ kind: "films", ...fetchBase }),
		fetchLeaderboard({ kind: "tv", ...fetchBase }),
		fetchLeaderboard({ kind: "episodes", ...fetchBase }),
		fetchLeaderboard({ kind: "games", ...fetchBase }),
		fetchMembersLeaderboard({
			sort: "reviews",
			...fetchBase,
			page: 1,
		}),
	]);

	const categories = buildMonthRecapCategories([
		{
			id: "films",
			title: "Most films watched",
			entries: mapLeaderboardEntries(films.entries),
		},
		{
			id: "tv",
			title: "Most TV watched",
			entries: mapLeaderboardEntries(tv.entries),
		},
		{
			id: "episodes",
			title: "Most episodes watched",
			entries: mapLeaderboardEntries(episodes.entries),
		},
		{
			id: "games",
			title: "Most games finished",
			entries: mapLeaderboardEntries(games.entries),
		},
		{
			id: "reviews",
			title: "Most reviews published",
			entries: mapLeaderboardEntries(reviews.items),
		},
	]);

	return {
		monthKey,
		monthLabel,
		tz,
		window: { start: start.toISOString(), end: end.toISOString() },
		categories,
	};
}
