import {
	db,
	profile,
	tv,
	tvEpisodeAir,
	tvWatch,
	tvWatchEpisode,
} from "@still/db";
import { and, asc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { buildEpisodeAirRows } from "./episode-air-rows";
import {
	type EpisodeNightCandidate,
	episodeNightCopy,
	pickEpisodeNightGroups,
} from "./episode-night-recipients";
import { addDays, localDayAt } from "./local-day";
import {
	deliverNotification,
	readNotificationPrefs,
} from "./notification-delivery";
import { tmdbApi } from "./tmdb";

export const EPISODE_NIGHT_PAGE_SIZE = 40;
/** A show refreshed less than this long ago is skipped. */
const REFRESH_AFTER_MS = 20 * 60 * 60_000;
const TMDB_CONCURRENCY = 4;
const FOLLOWING = ["watching", "rewatching"] as const;
const SYNC_LANGUAGE = "en-US";

export interface EpisodeNightStepResult {
	cursor: number | null;
	sent: number;
}

/** Shows someone follows with alerts on, needing a refresh, after `cursor`. */
async function showsToRefresh(
	cursor: number,
	runAt: number,
): Promise<number[]> {
	const staleBefore = new Date(runAt - REFRESH_AFTER_MS);
	const rows = await db
		.selectDistinct({ tvId: tvWatch.tvId })
		.from(tvWatch)
		.innerJoin(tv, eq(tv.tmdbId, tvWatch.tvId))
		.where(
			and(
				inArray(tvWatch.status, [...FOLLOWING]),
				eq(tvWatch.notifyNewEpisodes, true),
				gt(tvWatch.tvId, cursor),
				or(
					isNull(tv.episodeAirCheckedAt),
					lt(tv.episodeAirCheckedAt, staleBefore),
				),
			),
		)
		.orderBy(asc(tvWatch.tvId))
		.limit(EPISODE_NIGHT_PAGE_SIZE);
	return rows.map((r) => r.tvId);
}

/** One TMDb show request, plus one season request when something is upcoming. */
async function refreshShow(
	tvId: number,
	today: string,
	runAt: number,
): Promise<void> {
	const schedule = await tmdbApi.tvAirSchedule(tvId, {
		language: SYNC_LANGUAGE,
	});
	const nextSeason = schedule.next_episode_to_air?.season_number;
	const season =
		nextSeason == null
			? null
			: await tmdbApi.tvSeasonDetail(tvId, nextSeason, {
					language: SYNC_LANGUAGE,
				});
	const rows = buildEpisodeAirRows(schedule, season, today);

	// neon-http has no transactions: delete then insert. A reader in between sees
	// no dates for this show for a moment, which only delays its alert to the next run.
	await db.delete(tvEpisodeAir).where(eq(tvEpisodeAir.tvId, tvId));
	if (rows.length > 0) {
		await db.insert(tvEpisodeAir).values(rows.map((r) => ({ tvId, ...r })));
	}
	await db
		.update(tv)
		.set({ episodeAirCheckedAt: new Date(runAt) })
		.where(eq(tv.tmdbId, tvId));
}

/** Refresh up to one page. Returns the next cursor, or null when every show is done. */
export async function refreshEpisodeAirPage(
	cursor: number,
	runAt: number,
): Promise<number | null> {
	const ids = await showsToRefresh(cursor, runAt);
	const today = localDayAt(runAt, null).date;
	for (let i = 0; i < ids.length; i += TMDB_CONCURRENCY) {
		await Promise.all(
			ids
				.slice(i, i + TMDB_CONCURRENCY)
				.map((id) =>
					refreshShow(id, today, runAt).catch((err) =>
						console.error(`[episode-night] refresh tv=${id}`, err),
					),
				),
		);
	}
	return ids.length === EPISODE_NIGHT_PAGE_SIZE ? (ids.at(-1) ?? null) : null;
}

type CandidateRow = EpisodeNightCandidate & {
	preferences: Record<string, unknown> | null;
};

/** Unwatched episodes airing within a day of the run (UTC), for people with alerts on. */
async function loadCandidates(runAt: number): Promise<CandidateRow[]> {
	const utcToday = localDayAt(runAt, null).date;
	return db
		.select({
			userId: tvWatch.userId,
			timeZone: profile.timeZone,
			preferences: profile.preferences,
			tvId: tvWatch.tvId,
			showTitle: tv.title,
			seasonNumber: tvEpisodeAir.seasonNumber,
			episodeNumber: tvEpisodeAir.episodeNumber,
			airDate: tvEpisodeAir.airDate,
			lastSeason: tvWatch.lastSeason,
			unwatchedBefore: sql<number>`(${tvEpisodeAir.episodeNumber} - 1) - (
				select count(*)::int from ${tvWatchEpisode} w
				where w.tv_watch_id = ${tvWatch.id}
				  and w.season_number = ${tvEpisodeAir.seasonNumber}
				  and w.episode_number < ${tvEpisodeAir.episodeNumber}
			)`.mapWith(Number),
		})
		.from(tvEpisodeAir)
		.innerJoin(tvWatch, eq(tvWatch.tvId, tvEpisodeAir.tvId))
		.innerJoin(tv, eq(tv.tmdbId, tvWatch.tvId))
		.innerJoin(profile, eq(profile.userId, tvWatch.userId))
		.where(
			and(
				inArray(tvWatch.status, [...FOLLOWING]),
				eq(tvWatch.notifyNewEpisodes, true),
				sql`${tvEpisodeAir.airDate} between ${addDays(utcToday, -1)} and ${addDays(utcToday, 1)}`,
				sql`not exists (
					select 1 from ${tvWatchEpisode} w
					where w.tv_watch_id = ${tvWatch.id}
					  and w.season_number = ${tvEpisodeAir.seasonNumber}
					  and w.episode_number = ${tvEpisodeAir.episodeNumber}
				)`,
			),
		);
}

/** Write one inbox row per person. Returns how many rows were really inserted. */
export async function sendEpisodeNight(runAt: number): Promise<number> {
	const candidates = await loadCandidates(runAt);
	const prefsByUser = new Map(
		candidates.map((c) => [c.userId, readNotificationPrefs(c.preferences)]),
	);
	let sent = 0;
	for (const group of pickEpisodeNightGroups(candidates, runAt)) {
		const copy = episodeNightCopy(group.shows);
		const onlyShow = group.shows.length === 1 ? group.shows[0] : undefined;
		const inserted = await deliverNotification({
			userId: group.userId,
			kind: "tv.new_episode",
			title: copy.title,
			body: copy.body,
			dedupeKey: `episode-night:${group.localDate}`,
			prefs: prefsByUser.get(group.userId),
			payload: {
				href: copy.href,
				tvIds: group.shows.map((s) => s.tvId),
				...(onlyShow ? { tvId: onlyShow.tvId } : {}),
			},
		});
		if (inserted) sent += 1;
	}
	return sent;
}

/** One call from the scheduler: refresh a page, or send once every page is done. */
export async function runEpisodeNightStep(
	cursor: number,
	runAt: number,
): Promise<EpisodeNightStepResult> {
	const next = await refreshEpisodeAirPage(cursor, runAt);
	if (next !== null) return { cursor: next, sent: 0 };
	return { cursor: null, sent: await sendEpisodeNight(runAt) };
}
