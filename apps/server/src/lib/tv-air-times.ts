import type { BoundedTtlCache } from "./bounded-ttl-cache";
import type { TmdbTvAirSchedule } from "./tmdb";

/** What a small show tile says: the next episode, or how many seasons there are. */
export type TvAirTime = {
	next: { season: number; episode: number; airDate: string } | null;
	seasons: number | null;
};

/** One page of search results. */
export const AIR_TIMES_MAX_IDS = 20;
const PARALLEL_READS = 10;

/** `"1396,60059"` to show ids: whole positive numbers, no repeats, one page at most. */
export function parseAirTimeIds(raw: string | undefined): number[] {
	const ids = (raw ?? "")
		.split(",")
		.map(Number)
		.filter((id) => Number.isSafeInteger(id) && id > 0);
	return [...new Set(ids)].slice(0, AIR_TIMES_MAX_IDS);
}

export function mapAirTime(
	show: TmdbTvAirSchedule & { number_of_seasons?: number },
): TvAirTime {
	const next = show.next_episode_to_air;
	return {
		next: next?.air_date
			? {
					season: next.season_number,
					episode: next.episode_number,
					airDate: next.air_date,
				}
			: null,
		seasons: show.number_of_seasons || null,
	};
}

/**
 * Air times by show id, a few reads at a time so one search can't use up the
 * TMDb allowance. Shows that fail are left out and asked for again next time.
 */
export function createAirTimesReader(
	fetchShow: (id: number) => Promise<TmdbTvAirSchedule>,
	cache: BoundedTtlCache<TvAirTime>,
) {
	return async (ids: readonly number[]): Promise<Record<string, TvAirTime>> => {
		const read = async (id: number) => {
			const cached = cache.get(String(id));
			if (cached) return [String(id), cached] as const;
			const airTime = mapAirTime(await fetchShow(id));
			cache.set(String(id), airTime);
			return [String(id), airTime] as const;
		};
		const found: (readonly [string, TvAirTime])[] = [];
		for (let start = 0; start < ids.length; start += PARALLEL_READS) {
			const batch = await Promise.allSettled(
				ids.slice(start, start + PARALLEL_READS).map(read),
			);
			for (const result of batch) {
				if (result.status === "fulfilled") found.push(result.value);
				else console.warn("[tv-air-times] show skipped:", result.reason);
			}
		}
		return Object.fromEntries(found);
	};
}
