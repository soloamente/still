import { dayKey } from "@/lib/episode-night";

/** Next episode and season count for one show, from `/api/tv/air-times`. */
export type ShowAirTime = {
	next: { season: number; episode: number; airDate: string } | null;
	seasons: number | null;
};

const MS_PER_DAY = 86_400_000;
/** Up to two weeks away reads as a countdown, later as a date. */
const COUNTDOWN_DAYS = 14;

function whenLabel(airs: string, today: string): string | null {
	const days = Math.round((Date.parse(airs) - Date.parse(today)) / MS_PER_DAY);
	if (days < 0) return null;
	if (days === 0) return "today";
	if (days === 1) return "tomorrow";
	if (days <= COUNTDOWN_DAYS) return `in ${days} days`;
	const isThisYear = airs.slice(0, 4) === today.slice(0, 4);
	const date = new Intl.DateTimeFormat("en", {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
		...(isThisYear ? {} : { year: "numeric" }),
	}).format(new Date(airs));
	return `on ${date}`;
}

/**
 * The line under a show's name: "S5 E3 tomorrow", "Season 2 in 9 days", or
 * "5 seasons" when nothing is scheduled. Falls back to the year it started.
 */
export function showAirLine(
	airTime: ShowAirTime | null,
	firstAirYear: string | null,
	today: string,
): string | null {
	const next = airTime?.next;
	const airs = dayKey(next?.airDate);
	const when = airs ? whenLabel(airs, today) : null;
	if (next && when) {
		const isPremiere = next.episode === 1 && next.season > 0;
		const what = isPremiere
			? `Season ${next.season}`
			: `S${next.season} E${next.episode}`;
		return `${what} ${when}`;
	}
	const seasons = airTime?.seasons;
	if (seasons) return seasons === 1 ? "1 season" : `${seasons} seasons`;
	return firstAirYear;
}
