export interface NextEpisodePointer {
	seasonNumber: number;
	episodeNumber: number;
	episodeName?: string | null;
	airDate?: string | null;
	/** Air date of the episode before this one, in broadcast order. */
	previousAirDate?: string | null;
	/** TMDb picture from the episode itself. */
	stillPath?: string | null;
	/** Catalogue count for that season — used for “season progress” bars in continue-watching UIs. */
	seasonEpisodeCount: number;
}

interface SeasonEpisodes {
	episode_count?: number | null;
	episodes: readonly {
		season_number: number;
		episode_number: number;
		name?: string | null;
		air_date?: string | null;
		still_path?: string | null;
	}[];
}

/**
 * First unwatched episode of one season. `previousAirDate` is the latest date
 * seen so far: pass it in from the season before, and on to the season after.
 */
export function findNextInSeason(
	season: SeasonEpisodes,
	watched: ReadonlySet<string>,
	previousAirDate: string | null,
): { next: NextEpisodePointer | null; previousAirDate: string | null } {
	let latest = previousAirDate;
	for (const ep of season.episodes) {
		if (!watched.has(`${ep.season_number}:${ep.episode_number}`)) {
			return {
				next: {
					seasonNumber: ep.season_number,
					episodeNumber: ep.episode_number,
					episodeName: ep.name ?? null,
					airDate: ep.air_date ?? null,
					previousAirDate: latest,
					stillPath: ep.still_path ?? null,
					// Prefer the hydrated episode list length (TMDb `episode_count` can disagree slightly).
					seasonEpisodeCount: Math.max(
						season.episodes.length,
						season.episode_count ?? 0,
					),
				},
				previousAirDate: latest,
			};
		}
		latest = ep.air_date ?? latest;
	}
	return { next: null, previousAirDate: latest };
}
