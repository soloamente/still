import type {
	TvWatchEpisodeRow,
	TvWatchNextEpisode,
} from "@/lib/tv-watch-types";

/**
 * "5 left this season", counting the next episode. In words on purpose: a bar on
 * an episode's picture reads as stopped partway through that episode.
 */
export function continueWatchingSeasonLeftLabel(input: {
	nextEpisode: TvWatchNextEpisode | null;
	watchedEpisodes: TvWatchEpisodeRow[] | undefined;
}): string | null {
	const { nextEpisode, watchedEpisodes } = input;
	const total = nextEpisode?.seasonEpisodeCount;
	if (!nextEpisode || typeof total !== "number" || !(total > 0)) return null;
	const watched = new Set(
		(watchedEpisodes ?? [])
			.filter((e) => e.seasonNumber === nextEpisode.seasonNumber)
			.map((e) => e.episodeNumber),
	).size;
	return `${Math.max(total - watched, 1)} left this season`;
}
