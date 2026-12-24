import type { TvWatchBundle, TvWatchNextEpisode } from "@/lib/tv-watch-types";

const MS_PER_DAY = 86_400_000;
/** An unwatched episode counts as new for this many days after it airs. */
const NEW_EPISODE_DAYS = 7;

/**
 * Where a show's next episode stands. Days only: the catalogue has air dates,
 * never air times.
 */
export type EpisodeNight =
	/** `fill` is how far the wait has come (0–1), or null without an earlier date. */
	| { state: "waiting"; daysLeft: number; fill: number | null }
	| { state: "today" }
	| { state: "out" }
	| { state: "catching-up" };

/** `YYYY-MM-DD` from a date string, or from the `Date` the API client can turn it into. */
export function dayKey(value: unknown): string | null {
	const text =
		value instanceof Date
			? Number.isNaN(value.getTime())
				? ""
				: value.toISOString()
			: typeof value === "string"
				? value.trim()
				: "";
	const key = /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
	return key && !Number.isNaN(Date.parse(key)) ? key : null;
}

/** Whole days between two keys. Both parse as UTC, so clock changes cannot shift it. */
function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);
}

export function episodeNight(
	next: TvWatchNextEpisode | null,
	today: string,
): EpisodeNight {
	const airs = dayKey(next?.airDate);
	if (!airs) return { state: "catching-up" };

	const daysLeft = daysBetween(today, airs);
	if (daysLeft === 0) return { state: "today" };
	if (daysLeft < 0) {
		return { state: daysLeft >= -NEW_EPISODE_DAYS ? "out" : "catching-up" };
	}

	const previous = dayKey(next?.previousAirDate);
	const wait = previous ? daysBetween(previous, airs) : 0;
	return {
		state: "waiting",
		daysLeft,
		fill: wait > 0 ? Math.max(0, (wait - daysLeft) / wait) : null,
	};
}

export function episodeNightLabel(night: EpisodeNight): string | null {
	if (night.state === "today") return "Out today";
	if (night.state === "out") return "New episode";
	if (night.state === "catching-up") return null;
	return night.daysLeft === 1 ? "Tomorrow" : `In ${night.daysLeft} days`;
}

/** "S2 E4 · New episode", or "S2 E4 · 5 left this season" while catching up. */
export function continueWatchingMeta(
	next: TvWatchNextEpisode,
	label: string | null,
): string {
	const code = `S${next.seasonNumber} E${next.episodeNumber}`;
	return label ? `${code} · ${label}` : code;
}

/** Whether the episode is out, so it can be marked watched. */
export function hasEpisodeAired(
	next: TvWatchNextEpisode | null,
	today: string,
): boolean {
	const airs = dayKey(next?.airDate);
	return airs != null && airs <= today;
}

/**
 * Whether checking `marked` finished its season. `marked` was the first unwatched
 * episode, so the season is done once the next unwatched one is elsewhere. This
 * also covers filling a gap, which an episode count would miss.
 */
export function finishesSeason(
	marked: TvWatchNextEpisode,
	nextAfter: TvWatchNextEpisode | null,
): boolean {
	return nextAfter?.seasonNumber !== marked.seasonNumber;
}

const STATE_ORDER = { today: 0, out: 1, "catching-up": 2, waiting: 3 } as const;

/** Today first, then new, catching up in the order given, then the nearest wait. */
export function sortByEpisodeNight(
	items: readonly TvWatchBundle[],
	today: string,
): TvWatchBundle[] {
	return items
		.map((item) => ({ item, night: episodeNight(item.nextEpisode, today) }))
		.sort((a, b) => {
			if (a.night.state === "waiting" && b.night.state === "waiting") {
				return a.night.daysLeft - b.night.daysLeft;
			}
			return STATE_ORDER[a.night.state] - STATE_ORDER[b.night.state];
		})
		.map(({ item }) => item);
}
