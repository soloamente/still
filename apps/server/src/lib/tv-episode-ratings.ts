import { BoundedTtlCache } from "./bounded-ttl-cache";
import { getRealtimeRedis } from "./realtime-redis";
import { type TmdbSeasonBundle, tmdbApi } from "./tmdb";

export type EpisodeRating = {
	episode: number;
	name: string;
	airDate: string | null;
	/** 0–10 from TMDb voters; null when it has not aired or nobody has voted. */
	score: number | null;
	votes: number;
	runtime: number | null;
	stillPath: string | null;
};

export type SeasonRatings = {
	season: number;
	average: number | null;
	episodes: EpisodeRating[];
};

export type EpisodeRatings = {
	seasons: SeasonRatings[];
	best: { season: number; episode: number } | null;
	/** Runtime of everything aired so far. */
	totalMinutes: number;
};

type RawEpisode = {
	episode_number: number;
	name?: string;
	air_date?: string | null;
	vote_average?: number;
	vote_count?: number;
	runtime?: number | null;
	still_path?: string | null;
};

export type RawSeason = {
	season_number: number;
	episodes?: RawEpisode[];
};

/** TMDb accepts at most 20 appended sub-requests. */
const SEASONS_PER_REQUEST = 20;
/** A couple of 10s from two voters should not crown the best episode. */
const MIN_VOTES_FOR_BEST = 5;
const CACHE_SECONDS = 12 * 60 * 60;

/** Dev and Redis outages: keeps a page refresh from asking TMDb again. */
const memoryCache = new BoundedTtlCache<EpisodeRatings>(
	CACHE_SECONDS * 1000,
	100,
);

function toEpisodeRating(raw: RawEpisode, today: string): EpisodeRating {
	const airDate = raw.air_date?.slice(0, 10) || null;
	const hasAired = airDate != null && airDate <= today;
	const votes = raw.vote_count ?? 0;
	const vote = raw.vote_average ?? 0;
	return {
		episode: raw.episode_number,
		name: raw.name?.trim() || `Episode ${raw.episode_number}`,
		airDate,
		score:
			hasAired && votes > 0 && vote > 0 ? Math.round(vote * 10) / 10 : null,
		votes,
		runtime: raw.runtime ?? null,
		stillPath: raw.still_path ?? null,
	};
}

function averageScore(episodes: readonly EpisodeRating[]): number | null {
	const scores = episodes.flatMap((e) => (e.score == null ? [] : [e.score]));
	if (scores.length === 0) return null;
	const sum = scores.reduce((total, score) => total + score, 0);
	return Math.round((sum / scores.length) * 10) / 10;
}

function pickBest(seasons: readonly SeasonRatings[]): EpisodeRatings["best"] {
	let best: { season: number; episode: EpisodeRating } | null = null;
	for (const { season, episodes } of seasons) {
		for (const episode of episodes) {
			if (episode.score == null || episode.votes < MIN_VOTES_FOR_BEST) continue;
			const current = best?.episode;
			const isBetter =
				!current ||
				episode.score > (current.score ?? 0) ||
				(episode.score === current.score && episode.votes > current.votes);
			if (isBetter) best = { season, episode };
		}
	}
	return best ? { season: best.season, episode: best.episode.episode } : null;
}

export function buildEpisodeRatings(
	raw: readonly RawSeason[],
	today: string,
): EpisodeRatings {
	const seasons = raw
		.filter((s) => s.season_number > 0 && (s.episodes?.length ?? 0) > 0)
		.map((s): SeasonRatings => {
			const episodes = (s.episodes ?? [])
				.map((e) => toEpisodeRating(e, today))
				.toSorted((a, b) => a.episode - b.episode);
			return {
				season: s.season_number,
				average: averageScore(episodes),
				episodes,
			};
		})
		.toSorted((a, b) => a.season - b.season);

	const totalMinutes = seasons
		.flatMap((s) => s.episodes)
		.filter((e) => e.airDate != null && e.airDate <= today)
		.reduce((total, e) => total + (e.runtime ?? 0), 0);

	return { seasons, best: pickBest(seasons), totalMinutes };
}

export function seasonChunks(seasonNumbers: readonly number[]): number[][] {
	const chunks: number[][] = [];
	for (let i = 0; i < seasonNumbers.length; i += SEASONS_PER_REQUEST) {
		chunks.push(seasonNumbers.slice(i, i + SEASONS_PER_REQUEST));
	}
	return chunks;
}

function seasonsFromBundle(
	bundle: TmdbSeasonBundle,
	numbers: readonly number[],
): RawSeason[] {
	return numbers.flatMap((n) => {
		const season = bundle[`season/${n}`] as RawSeason | undefined;
		return season ? [season] : [];
	});
}

/** Every aired episode with its TMDb score, for the episode guide. */
export async function getEpisodeRatings(
	tvId: number,
	language: string,
): Promise<EpisodeRatings> {
	const key = `sense:episode-ratings:v1:${tvId}:${language}`;
	const remembered = memoryCache.get(key);
	if (remembered) return remembered;

	const redis = getRealtimeRedis();
	const cached = await redis?.get<EpisodeRatings>(key).catch((err) => {
		console.warn("[episode-ratings] cache read failed", err);
		return null;
	});
	if (cached) {
		memoryCache.set(key, cached);
		return cached;
	}

	// Most shows fit in the first request, which also says how many seasons there are.
	const firstNumbers = Array.from(
		{ length: SEASONS_PER_REQUEST },
		(_, i) => i + 1,
	);
	const first = await tmdbApi.tvSeasonBundle(tvId, firstNumbers, { language });
	const rest = (first.seasons ?? [])
		.map((s) => s.season_number)
		.filter((n) => n > SEASONS_PER_REQUEST);
	const restBundles = await Promise.all(
		seasonChunks(rest).map(async (numbers) =>
			seasonsFromBundle(
				await tmdbApi.tvSeasonBundle(tvId, numbers, { language }),
				numbers,
			),
		),
	);

	const ratings = buildEpisodeRatings(
		[...seasonsFromBundle(first, firstNumbers), ...restBundles.flat()],
		new Date().toISOString().slice(0, 10),
	);
	memoryCache.set(key, ratings);
	void redis?.set(key, ratings, { ex: CACHE_SECONDS }).catch((err) => {
		console.warn("[episode-ratings] cache write failed", err);
	});
	return ratings;
}
