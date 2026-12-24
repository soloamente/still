import {
	formatHeroDate,
	formatHeroRuntime,
} from "@/lib/listing-detail-hero-facts";

export type GuideCell = { season: number; episode: number };

const LONG_WATCH_MINUTES = 10 * 60;
/** Almost nothing on TMDb scores under this, so the bars start here. */
const BAR_FLOOR = 5.5;
const BAR_CEILING = 10;
const SHORTEST_BAR = 0.14;

/** How much of the graph's height a score fills, 0 to 1. No score is a stub. */
export function scoreBarHeight(score: number | null): number {
	if (score == null) return SHORTEST_BAR / 2;
	const share = (score - BAR_FLOOR) / (BAR_CEILING - BAR_FLOOR);
	return Math.min(1, Math.max(SHORTEST_BAR, share));
}

/** Which cards a sideways rail shows: the first one, and how many fit whole. */
export function railWindow({
	scrollLeft,
	width,
	step,
	gap,
	count,
}: {
	scrollLeft: number;
	width: number;
	/** One card plus the gap after it. */
	step: number;
	gap: number;
	count: number;
}): { first: number; fits: number } {
	if (step <= 0 || count === 0) return { first: 0, fits: 1 };
	// Half a pixel of slack: widths from percentages never add up exactly.
	const fits = Math.max(1, Math.floor((width + gap + 0.5) / step));
	const last = Math.max(0, count - 1);
	return {
		first: Math.min(last, Math.max(0, Math.round(scrollLeft / step))),
		fits,
	};
}

/** Has this episode aired? One without a date is taken as aired. */
export function hasAired(airDate: unknown, now: number): boolean {
	return !(Date.parse(formatHeroDate(airDate) ?? "") > now);
}

/** Episodes of one season: how many are watched, and how many can't be yet. */
export function seasonProgress(
	season: {
		season: number;
		episodes: readonly { episode: number; airDate: unknown }[];
	},
	/** "season:episode" keys. */
	watchedKeys: ReadonlySet<string>,
	now: number,
): { watched: number; total: number; unaired: number } {
	let watched = 0;
	let unaired = 0;
	for (const e of season.episodes) {
		if (watchedKeys.has(`${season.season}:${e.episode}`)) watched += 1;
		else if (!hasAired(e.airDate, now)) unaired += 1;
	}
	return { watched, total: season.episodes.length, unaired };
}

/** "49 hours": to the minute for a short show, rounded for a long one. */
export function formatWatchTime(minutes: number): string | null {
	if (minutes < LONG_WATCH_MINUTES) return formatHeroRuntime(minutes);
	return `${Math.round(minutes / 60).toLocaleString("en-US")} hours`;
}
