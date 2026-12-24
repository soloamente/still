import { db, log, movie } from "@still/db";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";

import { fetchOverlapDiarySlices } from "./fetch-overlap-diary-slices";
import { buildOverlapDiaryMap } from "./sense-taste-overlap";
import {
	fetchDismissedMoviesWithMetadata,
	fetchDismissedMovieTmdbIds,
} from "./taste-dismissed-movie-store";
import { resolveTasteNeighbors } from "./taste-neighbor-discovery";
import {
	applyRepeatGenreDownweight,
	buildDismissNegativeProfile,
	buildWeightedTasteProfile,
	genrePhraseFromWeights,
	scoreSoloCandidate,
	type TasteProfileSlice,
} from "./taste-profile";
import {
	applyDismissSimilarityPenalty,
	type DismissMetadata,
	mmrSelectCandidates,
	normalizeScores,
} from "./taste-scoring-math";
import {
	type LikedTitle,
	likedTitlesFromDiary,
	similarLikedTitles,
	type TasteReasonTitle,
} from "./taste-similar-titles";
import { fetchSocialCandidates } from "./taste-social-candidates";
import { fetchStratifiedCandidates } from "./taste-stratified-candidates";
import {
	buildTasteMatchExcludeIds,
	fetchWatchlistMovieTmdbIds,
} from "./taste-watchlist-exclusion";
import { traceTiming } from "./trace-timing";

/** Minimum diary rows before taste-matched rail replaces cold-start (ST.4). */
export const TASTE_MATCH_MIN_LOGS = 10;

/** Success criteria: at least this many unseen titles in the rail. */
export const TASTE_MATCH_MIN_RESULTS = 6;

/** Enough titles for wide taste rails (`auto-fill` grid on `/home` Movies). */
export const TASTE_MATCH_TARGET_RESULTS = 24;

/** Platform popularity baseline for niche calibration when catalogue sample unavailable. */
const PLATFORM_MEDIAN_POPULARITY = 30;

const SOCIAL_BLEND_MIN_CANDIDATES = 5;
const SOCIAL_BLEND_SOLO_WEIGHT = 0.6;
const SOCIAL_BLEND_SOCIAL_WEIGHT = 0.4;
const MMR_LAMBDA = 0.35;

export type TasteMatchMovie = {
	tmdbId: number;
	title: string;
	posterPath: string | null;
	backdropPath?: string | null;
	year: number | null;
	/** Patron diary aggregate — display scale 0–10. */
	communityAverage?: number | null;
	communityRatingsCount?: number;
	/** YouTube/Vimeo embed key when TMDb lists a trailer. */
	trailerKey?: string | null;
	trailerSite?: string | null;
	/** Keyword-derived festival mark id for the home hero badge. */
	festivalIcon?: string | null;
	/** TMDb `images.logos` title treatment for the home hero lockup. */
	logoPath?: string | null;
	/** First two TMDb genre names for the hero meta line. */
	genres?: string[];
	/** Catalogue overview shown under the hero meta line. */
	overview?: string | null;
	/** Short release date, e.g. "Mar 7, 2014". Falls back to the year in the UI. */
	releaseLabel?: string | null;
	/** Subscription service in the patron's watch region, when one has it. */
	streamingProvider?: { providerName: string; logoPath: string | null } | null;
	/** The patron's own liked titles closest to this one, best first. */
	becauseOf?: TasteReasonTitle[];
	/**
	 * MMR score copied from the survivor that made the rail. Present on ranked
	 * rows. Rows built before MMR omit it.
	 */
	score?: number;
	/**
	 * Movie payloads omit this. TV for-you stamps `"tv"` so clients can tell
	 * a show id from a film id in the same `movies` array.
	 */
	mediaKind?: "movie" | "tv";
};

export type TasteMatchedDiscoveryPayload = {
	coldStart: boolean;
	/** Short phrase for rail title, e.g. "drama and thriller". */
	genrePhrase: string | null;
	movies: TasteMatchMovie[];
	/** Watchlist ∪ diary ids — client reconciliation for the taste hero. */
	consumedTmdbIds?: number[];
	/**
	 * TV for-you only. `few-shows` is under 10 logged shows, `thin-pool` is
	 * under 6 ranked titles, `ready` means the series rail can pick. Movie
	 * payloads omit this.
	 */
	seriesGate?: "ready" | "few-shows" | "thin-pool";
};

export type TasteMatchServeMeta = {
	socialCount: number;
	soloCount: number;
	neighborCount: number;
	nicheBoostApplied: boolean;
	dismissCount: number;
};

export type TasteMatchedDiscoveryResult = {
	payload: TasteMatchedDiscoveryPayload;
	meta: TasteMatchServeMeta;
};

export type ScoredTasteMatchCandidate = {
	row: TasteMatchMovie;
	score: number;
	genreIds: number[];
	year: number | null;
	originalLanguage?: string | null;
};

type ScoreTasteMatchResult = {
	coldStart: boolean;
	genrePhrase: string | null;
	scored: ScoredTasteMatchCandidate[];
	/** What a pick can be called similar to. */
	likedTitles?: readonly LikedTitle[];
	meta: TasteMatchServeMeta;
};

type CandidateEntry = {
	tmdbId: number;
	row: TasteMatchMovie;
	genreIds: number[];
	year: number | null;
	originalLanguage: string | null;
	popularity: number | null;
};

function percentile75(values: number[]): number {
	if (values.length === 0) return PLATFORM_MEDIAN_POPULARITY;
	const sorted = [...values].sort((a, b) => a - b);
	const idx = Math.floor(sorted.length * 0.75);
	return sorted[Math.min(idx, sorted.length - 1)] ?? PLATFORM_MEDIAN_POPULARITY;
}

export function topGenreIdsFromProfile(
	genreWeights: Map<number, number>,
	limit: number,
): number[] {
	return [...genreWeights.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, limit)
		.map(([id]) => id);
}

/**
 * Pure merge path — solo/social blend, dismiss layer 1, for unit tests and orchestrator.
 */
export function mergeBlendAndPenalizeCandidates(input: {
	candidates: CandidateEntry[];
	soloScores: Map<number, number>;
	socialScores: Map<number, number>;
	dismissMetadata: DismissMetadata[];
}): ScoredTasteMatchCandidate[] {
	const soloNorm = normalizeScores(
		[...input.soloScores.entries()].map(([key, score]) => ({ key, score })),
	);
	const socialNorm = normalizeScores(
		[...input.socialScores.entries()].map(([key, score]) => ({ key, score })),
	);

	const useSocialBlend =
		[...input.socialScores.values()].filter((score) => score > 0).length >=
		SOCIAL_BLEND_MIN_CANDIDATES;

	const scored: ScoredTasteMatchCandidate[] = [];

	for (const candidate of input.candidates) {
		const solo = soloNorm.get(candidate.tmdbId) ?? 0;
		const social = socialNorm.get(candidate.tmdbId) ?? 0;
		const blended = useSocialBlend
			? solo * SOCIAL_BLEND_SOLO_WEIGHT + social * SOCIAL_BLEND_SOCIAL_WEIGHT
			: solo;

		const finalScore = applyDismissSimilarityPenalty(
			blended,
			{
				genreIds: candidate.genreIds,
				year: candidate.year,
				originalLanguage: candidate.originalLanguage,
			},
			input.dismissMetadata,
		);

		if (finalScore <= 0) continue;

		scored.push({
			row: candidate.row,
			score: finalScore,
			genreIds: candidate.genreIds,
			year: candidate.year,
			originalLanguage: candidate.originalLanguage,
		});
	}

	return scored.sort((a, b) => b.score - a.score);
}

/**
 * Score unseen catalogue candidates for a patron — excludes logged and dismissed titles.
 * Returns the full ranked pool (pre-MMR) for dismiss replacement picks.
 */
export async function scoreTasteMatchCandidatesForUser(
	userId: string,
): Promise<ScoreTasteMatchResult> {
	/** Column-scoped on purpose: never select whole movie rows (tmdb_json). Movie logs only — TV rows share this table. */
	const rows = await traceTiming("taste", "viewerDiaryRows", () =>
		db
			.select({
				rating: log.rating,
				movieId: log.movieId,
				title: movie.title,
				posterPath: movie.posterPath,
				genreIds: movie.genreIds,
				year: movie.year,
				originalLanguage: movie.originalLanguage,
				popularity: movie.popularity,
			})
			.from(log)
			.leftJoin(movie, eq(log.movieId, movie.tmdbId))
			.where(
				and(
					eq(log.userId, userId),
					isNull(log.removedAt),
					isNotNull(log.movieId),
				),
			)
			.orderBy(desc(log.watchedAt)),
	);

	const movieRows = rows.filter((row) => row.movieId != null);
	if (movieRows.length < TASTE_MATCH_MIN_LOGS) {
		return {
			coldStart: true,
			genrePhrase: null,
			scored: [],
			meta: {
				socialCount: 0,
				soloCount: 0,
				neighborCount: 0,
				nicheBoostApplied: false,
				dismissCount: 0,
			},
		};
	}

	const total = movieRows.length;
	const slices: TasteProfileSlice[] = movieRows.map((row, index) => ({
		genreIds: row.genreIds ?? [],
		rating: row.rating,
		year: row.year ?? null,
		originalLanguage: row.originalLanguage ?? null,
		popularity: row.popularity ?? null,
		index,
		total,
		movieTmdbId: row.movieId ?? undefined,
	}));

	const profile = buildWeightedTasteProfile(slices);
	const genrePhrase = genrePhraseFromWeights(profile);
	const [dismissedIds, watchlistMovieIds] = await Promise.all([
		fetchDismissedMovieTmdbIds(userId),
		fetchWatchlistMovieTmdbIds(userId),
	]);
	const excludeIds = buildTasteMatchExcludeIds({
		loggedMovieIds: [...profile.loggedMovieIds],
		dismissedIds,
		watchlistMovieIds,
	});
	const topGenreIds = topGenreIdsFromProfile(profile.genreWeights, 3);

	const nicheBoost = profile.medianPopularity < PLATFORM_MEDIAN_POPULARITY;
	const viewerPopularityP75 = percentile75(profile.popularitySamples);

	let stratifiedCandidates: Awaited<
		ReturnType<typeof fetchStratifiedCandidates>
	> = [];
	let dismissedMetadata: Awaited<
		ReturnType<typeof fetchDismissedMoviesWithMetadata>
	> = [];
	let socialCandidates = new Map<
		number,
		Awaited<ReturnType<typeof fetchSocialCandidates>> extends Map<
			number,
			infer V
		>
			? V
			: never
	>();

	let neighborCount = 0;

	try {
		const viewerSlices = await traceTiming("taste", "overlapDiarySlices", () =>
			fetchOverlapDiarySlices(userId),
		);
		const viewerMap = buildOverlapDiaryMap(viewerSlices);

		const [stratified, dismissed, neighbors] = await Promise.all([
			traceTiming("taste", "stratifiedCandidates", () =>
				fetchStratifiedCandidates({ topGenreIds, excludeTmdbIds: excludeIds }),
			),
			traceTiming("taste", "dismissedMovies", () =>
				fetchDismissedMoviesWithMetadata(userId, 50),
			),
			traceTiming("taste", "resolveTasteNeighbors", () =>
				resolveTasteNeighbors({
					viewerId: userId,
					viewerMap,
					minSharedTitles: 3,
					minCompatibility: 40,
					limit: 20,
				}),
			),
		]);

		stratifiedCandidates = stratified;
		dismissedMetadata = dismissed;
		neighborCount = neighbors.length;
		socialCandidates = await traceTiming("taste", "socialCandidates", () =>
			fetchSocialCandidates({
				viewerId: userId,
				neighbors,
				excludeTmdbIds: excludeIds,
			}),
		);
	} catch (err) {
		console.error("[taste-match] neighbor/social fetch failed; solo-only", {
			userId,
			err,
		});
		const [stratified, dismissed] = await Promise.all([
			fetchStratifiedCandidates({ topGenreIds, excludeTmdbIds: excludeIds }),
			fetchDismissedMoviesWithMetadata(userId, 50),
		]);
		stratifiedCandidates = stratified;
		dismissedMetadata = dismissed;
	}

	const negativeProfile = buildDismissNegativeProfile(dismissedMetadata);
	const dismissMetadata: DismissMetadata[] = dismissedMetadata.map((row) => ({
		genreIds: row.genreIds,
		year: row.year,
		originalLanguage: row.originalLanguage,
	}));

	const candidateMap = new Map<number, CandidateEntry>();

	for (const row of stratifiedCandidates) {
		candidateMap.set(row.tmdbId, {
			tmdbId: row.tmdbId,
			row: {
				tmdbId: row.tmdbId,
				title: row.title,
				posterPath: row.posterPath,
				year: row.year,
			},
			genreIds: row.genreIds,
			year: row.year,
			originalLanguage: row.originalLanguage,
			popularity: row.popularity,
		});
	}

	for (const social of socialCandidates.values()) {
		if (candidateMap.has(social.tmdbId)) continue;
		candidateMap.set(social.tmdbId, {
			tmdbId: social.tmdbId,
			row: {
				tmdbId: social.tmdbId,
				title: social.title,
				posterPath: social.posterPath,
				year: social.year,
			},
			genreIds: social.genreIds,
			year: social.year,
			originalLanguage: social.originalLanguage,
			popularity: social.popularity,
		});
	}

	const soloScores = new Map<number, number>();
	const socialScores = new Map<number, number>();

	for (const candidate of candidateMap.values()) {
		const metadata = {
			genreIds: candidate.genreIds,
			year: candidate.year,
			originalLanguage: candidate.originalLanguage,
			popularity: candidate.popularity,
		};

		let soloRaw = scoreSoloCandidate(metadata, profile, {
			nicheBoost,
			viewerPopularityP75,
		});
		soloRaw = applyRepeatGenreDownweight(
			soloRaw,
			metadata,
			profile,
			negativeProfile,
		);
		if (soloRaw > 0) soloScores.set(candidate.tmdbId, soloRaw);

		const social = socialCandidates.get(candidate.tmdbId);
		if (social != null && social.socialScore > 0) {
			socialScores.set(candidate.tmdbId, social.socialScore);
		}
	}

	const scored = mergeBlendAndPenalizeCandidates({
		candidates: [...candidateMap.values()],
		soloScores,
		socialScores,
		dismissMetadata,
	});

	return {
		coldStart: false,
		genrePhrase,
		scored,
		likedTitles: likedTitlesFromDiary(
			movieRows.map((row) => ({ ...row, tmdbId: row.movieId })),
		),
		meta: {
			socialCount: [...socialScores.keys()].length,
			soloCount: [...soloScores.keys()].length,
			neighborCount,
			nicheBoostApplied: nicheBoost,
			dismissCount: dismissedMetadata.length,
		},
	};
}

/** Fewer than `TASTE_MATCH_MIN_RESULTS` MMR survivors is cold start. */
function payloadFromScoredResult(
	result: ScoreTasteMatchResult,
): TasteMatchedDiscoveryPayload {
	if (result.coldStart) {
		return { coldStart: true, genrePhrase: null, movies: [] };
	}

	const mmrPool = result.scored.map((entry) => ({
		id: entry.row.tmdbId,
		score: entry.score,
		genreIds: entry.genreIds,
		year: entry.year,
	}));

	const selected = mmrSelectCandidates(mmrPool, {
		limit: TASTE_MATCH_TARGET_RESULTS,
		lambda: MMR_LAMBDA,
	});

	const scoredById = new Map(
		result.scored.map((entry) => [entry.row.tmdbId, entry]),
	);
	const likedTitles = result.likedTitles ?? [];
	const movies = selected
		.map((entry): TasteMatchMovie | null => {
			const scored = scoredById.get(entry.id);
			if (!scored) return null;
			const becauseOf = similarLikedTitles(scored, likedTitles);
			// Hero ranking reads this score. It is the MMR survivor's score, not a rescore.
			return {
				...scored.row,
				score: entry.score,
				...(becauseOf.length > 0 ? { becauseOf } : {}),
			};
		})
		.filter((row): row is TasteMatchMovie => row != null);

	if (movies.length < TASTE_MATCH_MIN_RESULTS) {
		return { coldStart: true, genrePhrase: null, movies: [] };
	}

	return {
		coldStart: false,
		genrePhrase: result.genrePhrase,
		movies,
	};
}

/** TV scorer name for this helper. Body stays the movie MMR payload path. */
export { payloadFromScoredResult as toTasteMatchedDiscoveryPayload };

/** Full discovery payload plus serve metadata for analytics. */
export async function buildTasteMatchedDiscoveryWithMeta(
	userId: string,
): Promise<TasteMatchedDiscoveryResult> {
	const result = await traceTiming("taste", "scoreCandidates", () =>
		scoreTasteMatchCandidatesForUser(userId),
	);
	let payload = payloadFromScoredResult(result);
	if (!payload.coldStart && payload.movies.length > 0) {
		const [
			{ enrichTasteMatchMovies },
			{ fetchTasteStreamingProviders, withStreamingProviders },
		] = await Promise.all([
			import("./taste-match-enrichment"),
			import("./taste-streaming-provider"),
		]);
		const [enriched, providers] = await Promise.all([
			traceTiming("taste", "enrichMovies", () =>
				enrichTasteMatchMovies(payload.movies),
			),
			fetchTasteStreamingProviders(
				userId,
				payload.movies.map((row) => row.tmdbId),
				"movie",
			),
		]);
		payload = {
			...payload,
			movies: withStreamingProviders(enriched, providers),
		};
	}
	const { finalizeTasteMatchedPayload } = await import(
		"./taste-consumed-movies"
	);
	payload = await traceTiming("taste", "finalizePayload", () =>
		finalizeTasteMatchedPayload(userId, payload),
	);
	return {
		payload,
		meta: result.meta,
	};
}

/**
 * Social-augmented taste-matched movie picks — stratified pool, neighbor signal,
 * MMR diversity, dismiss-aware scoring.
 */
export async function buildTasteMatchedDiscovery(
	userId: string,
): Promise<TasteMatchedDiscoveryPayload> {
	const { payload } = await buildTasteMatchedDiscoveryWithMeta(userId);
	return payload;
}

/** How many genre names fit on the home hero meta line. */
const TASTE_HERO_GENRE_LIMIT = 2;

/**
 * Genre names for the taste-hero lockup. Reads the small `genres` array only —
 * callers project that path instead of the whole `tmdb_json` document.
 */
export function pickTasteHeroGenreNames(
	tmdbJson: Record<string, unknown> | null | undefined,
): string[] {
	const genres = tmdbJson?.genres;
	if (!Array.isArray(genres)) return [];
	const names: string[] = [];
	for (const row of genres) {
		if (names.length >= TASTE_HERO_GENRE_LIMIT) break;
		if (typeof row !== "object" || row === null) continue;
		const name = (row as { name?: unknown }).name;
		if (typeof name !== "string") continue;
		const trimmed = name.trim();
		if (trimmed.length === 0) continue;
		names.push(trimmed);
	}
	return names;
}

/** Trimmed TMDb overview for the hero blurb. Empty copy stays hidden. */
export function pickTasteHeroOverview(
	overview: string | null | undefined,
): string | null {
	const text = overview?.trim();
	if (!text) return null;
	return text;
}

const TASTE_HERO_RELEASE_MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const;

/**
 * Short release date for the hero meta line. Calendar dates are read from the
 * `YYYY-MM-DD` prefix so a midnight timestamp does not shift a day.
 */
export function formatTasteHeroReleaseDate(
	value: Date | string | null | undefined,
): string | null {
	if (typeof value === "string") {
		const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
		if (match) {
			const year = Number(match[1]);
			const month = TASTE_HERO_RELEASE_MONTHS[Number(match[2]) - 1];
			const day = Number(match[3]);
			if (month && day >= 1 && day <= 31) return `${month} ${day}, ${year}`;
		}
	}
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		const month = TASTE_HERO_RELEASE_MONTHS[value.getUTCMonth()];
		if (!month) return null;
		return `${month} ${value.getUTCDate()}, ${value.getUTCFullYear()}`;
	}
	return null;
}
