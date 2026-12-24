import { addDays } from "./local-day";
import type {
	TmdbEpisodeSummary,
	TmdbSeasonDetail,
	TmdbTvAirSchedule,
} from "./tmdb";

export const EPISODE_AIR_DAYS_BACK = 14;
export const EPISODE_AIR_DAYS_AHEAD = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface EpisodeAirRow {
	seasonNumber: number;
	episodeNumber: number;
	airDate: string;
}

function toRow(
	ep: TmdbEpisodeSummary | null | undefined,
): EpisodeAirRow | null {
	const airDate = ep?.air_date?.trim() ?? "";
	if (!ep || !DAY.test(airDate)) return null;
	return {
		seasonNumber: ep.season_number,
		episodeNumber: ep.episode_number,
		airDate,
	};
}

/**
 * Rows to store for one show: the latest aired episode, plus the upcoming
 * episode's season inside the window. Sorted by season then episode.
 */
export function buildEpisodeAirRows(
	schedule: TmdbTvAirSchedule,
	upcomingSeason: TmdbSeasonDetail | null,
	today: string,
): EpisodeAirRow[] {
	const from = addDays(today, -EPISODE_AIR_DAYS_BACK);
	const to = addDays(today, EPISODE_AIR_DAYS_AHEAD);
	const byKey = new Map<string, EpisodeAirRow>();
	const add = (row: EpisodeAirRow | null) => {
		if (row) byKey.set(`${row.seasonNumber}:${row.episodeNumber}`, row);
	};

	add(toRow(schedule.last_episode_to_air));
	for (const ep of upcomingSeason?.episodes ?? []) {
		const row = toRow(ep);
		if (row && row.airDate >= from && row.airDate <= to) add(row);
	}
	const next = toRow(schedule.next_episode_to_air);
	if (next && next.airDate <= to) add(next);

	return [...byKey.values()].sort(
		(a, b) =>
			a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
	);
}
