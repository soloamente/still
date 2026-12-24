import { localDayAt } from "./local-day";

/** Local hours, inclusive start and exclusive end. Four runs 6 hours apart hit each zone once. */
export const SEND_WINDOW_START_HOUR = 15;
export const SEND_WINDOW_END_HOUR = 21;
/** More unwatched episodes than this before today's one, and the person hears nothing. */
export const MAX_EPISODES_BEHIND = 3;

/** One unwatched episode airing near the run, for one person who follows the show. */
export interface EpisodeNightCandidate {
	userId: string;
	timeZone: string | null;
	tvId: number;
	showTitle: string;
	seasonNumber: number;
	episodeNumber: number;
	airDate: string;
	/** `tv_watch.last_season`; null before anything was watched. */
	lastSeason: number | null;
	/** Unwatched episodes of the same season numbered below this one. */
	unwatchedBefore: number;
}

export interface EpisodeNightShow {
	tvId: number;
	title: string;
	episodes: { seasonNumber: number; episodeNumber: number }[];
}

export interface EpisodeNightGroup {
	userId: string;
	localDate: string;
	shows: EpisodeNightShow[];
}

export interface EpisodeNightCopy {
	title: string;
	body: string;
	href: string;
}

function isCloseEnough(c: EpisodeNightCandidate): boolean {
	if (c.unwatchedBefore > MAX_EPISODES_BEHIND) return false;
	if (c.seasonNumber <= 1) return true;
	return (c.lastSeason ?? 0) >= c.seasonNumber - 1;
}

function inSendWindow(hour: number): boolean {
	return hour >= SEND_WINDOW_START_HOUR && hour < SEND_WINDOW_END_HOUR;
}

function byEpisode(
	a: { seasonNumber: number; episodeNumber: number },
	b: { seasonNumber: number; episodeNumber: number },
): number {
	return a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber;
}

/** Candidates → one group per person whose clock is in the window and whose shows air today. */
export function pickEpisodeNightGroups(
	candidates: readonly EpisodeNightCandidate[],
	runAt: number,
): EpisodeNightGroup[] {
	const groups = new Map<string, EpisodeNightGroup>();
	for (const c of candidates) {
		const local = localDayAt(runAt, c.timeZone);
		if (!inSendWindow(local.hour)) continue;
		if (c.airDate !== local.date || !isCloseEnough(c)) continue;

		const group = groups.get(c.userId) ?? {
			userId: c.userId,
			localDate: local.date,
			shows: [],
		};
		let show = group.shows.find((s) => s.tvId === c.tvId);
		if (!show) {
			show = { tvId: c.tvId, title: c.showTitle, episodes: [] };
			group.shows.push(show);
		}
		show.episodes.push({
			seasonNumber: c.seasonNumber,
			episodeNumber: c.episodeNumber,
		});
		groups.set(c.userId, group);
	}
	return [...groups.values()].map((group) => ({
		...group,
		shows: group.shows.map((show) => ({
			...show,
			episodes: [...show.episodes].sort(byEpisode),
		})),
	}));
}

const NAMES_SHOWN = 3;

/** Inbox copy. Never names an episode, so it never spoils one. */
export function episodeNightCopy(
	shows: readonly EpisodeNightShow[],
): EpisodeNightCopy {
	const [first] = shows;
	const firstEpisode = first?.episodes[0];
	const lastEpisode = first?.episodes.at(-1);
	if (!first || !firstEpisode || !lastEpisode) {
		throw new Error("episodeNightCopy needs a show with an episode");
	}

	if (shows.length === 1) {
		const href = `/tv/${first.tvId}#tv-section-progress`;
		if (first.episodes.length === 1) {
			return {
				title: `${first.title} airs today`,
				body: `Season ${firstEpisode.seasonNumber}, episode ${firstEpisode.episodeNumber}`,
				href,
			};
		}
		return {
			title: `${first.title} season ${firstEpisode.seasonNumber} airs today`,
			body: `Episodes ${firstEpisode.episodeNumber} to ${lastEpisode.episodeNumber}`,
			href,
		};
	}

	const names = shows
		.slice(0, NAMES_SHOWN)
		.map((s) => s.title)
		.join(", ");
	const rest = shows.length - NAMES_SHOWN;
	return {
		title: `${shows.length} of your shows air today`,
		body: rest > 0 ? `${names} and ${rest} more` : names,
		href: "/home",
	};
}
