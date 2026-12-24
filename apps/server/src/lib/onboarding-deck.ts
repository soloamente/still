import { db, game, movie, tv } from "@still/db";
import { inArray, sql } from "drizzle-orm";

import { ensureMovieCached } from "./ensure-movie-cached";
import {
	ONBOARDING_DECK_GAME_IDS,
	ONBOARDING_DECK_MOVIE_IDS,
	ONBOARDING_DECK_TV_IDS,
} from "./onboarding-deck-pool";
import { type OnboardingTitleKind, orderDeckTitles } from "./onboarding-taste";
import { ensureTvCached } from "./tv-cache";

export type OnboardingDeckTitle = {
	kind: OnboardingTitleKind;
	id: number;
	title: string;
	year: number | null;
	posterUrl: string;
	/** TMDb genre ids as text, or IGDB genre names. */
	genres: string[];
};

export type OnboardingDeck = {
	movies: OnboardingDeckTitle[];
	shows: OnboardingDeckTitle[];
	games: OnboardingDeckTitle[];
};

const DECK_TTL_MS = 6 * 60 * 60 * 1000;
/** A deck with gaps is worth another look soon. */
const PARTIAL_DECK_TTL_MS = 5 * 60 * 1000;
const FILL_CHUNK = 6;

let cached: { deck: OnboardingDeck; expiresAt: number } | null = null;
let inFlight: Promise<OnboardingDeck> | null = null;

function tmdbPoster(path: string): string {
	return `https://image.tmdb.org/t/p/w780${path}`;
}

async function loadMovies(): Promise<OnboardingDeckTitle[]> {
	const rows = await db
		.select({
			id: movie.tmdbId,
			title: movie.title,
			year: movie.year,
			posterPath: movie.posterPath,
			genreIds: movie.genreIds,
		})
		.from(movie)
		.where(inArray(movie.tmdbId, [...ONBOARDING_DECK_MOVIE_IDS]));
	return orderDeckTitles(
		ONBOARDING_DECK_MOVIE_IDS,
		rows.flatMap((row) =>
			row.posterPath
				? {
						kind: "movie" as const,
						id: row.id,
						title: row.title,
						year: row.year,
						posterUrl: tmdbPoster(row.posterPath),
						genres: (row.genreIds ?? []).map(String),
					}
				: [],
		),
	);
}

async function loadShows(): Promise<OnboardingDeckTitle[]> {
	const rows = await db
		.select({
			id: tv.tmdbId,
			title: tv.title,
			year: tv.year,
			posterPath: tv.posterPath,
			genreIds: tv.genreIds,
		})
		.from(tv)
		.where(inArray(tv.tmdbId, [...ONBOARDING_DECK_TV_IDS]));
	return orderDeckTitles(
		ONBOARDING_DECK_TV_IDS,
		rows.flatMap((row) =>
			row.posterPath
				? {
						kind: "tv" as const,
						id: row.id,
						title: row.title,
						year: row.year,
						posterUrl: tmdbPoster(row.posterPath),
						genres: (row.genreIds ?? []).map(String),
					}
				: [],
		),
	);
}

function gameGenres(genres: unknown): string[] {
	if (!Array.isArray(genres)) return [];
	return genres.filter((genre): genre is string => typeof genre === "string");
}

async function loadGames(): Promise<OnboardingDeckTitle[]> {
	const rows = await db
		.select({
			id: game.igdbId,
			title: game.title,
			year: game.year,
			coverUrl: game.coverUrl,
			// Only the genres: the whole payload is large.
			genres: sql<unknown>`${game.detailPayload}->'genres'`,
		})
		.from(game)
		.where(inArray(game.igdbId, [...ONBOARDING_DECK_GAME_IDS]));
	return orderDeckTitles(
		ONBOARDING_DECK_GAME_IDS,
		rows.flatMap((row) =>
			row.coverUrl
				? {
						kind: "game" as const,
						id: row.id,
						title: row.title,
						year: row.year,
						posterUrl: row.coverUrl,
						genres: gameGenres(row.genres),
					}
				: [],
		),
	);
}

async function fillMissing(
	ids: readonly number[],
	present: readonly OnboardingDeckTitle[],
	ensure: (id: number) => Promise<unknown>,
): Promise<number> {
	const have = new Set(present.map((title) => title.id));
	const missing = ids.filter((id) => !have.has(id));
	for (let i = 0; i < missing.length; i += FILL_CHUNK) {
		await Promise.allSettled(missing.slice(i, i + FILL_CHUNK).map(ensure));
	}
	return missing.length;
}

async function buildDeck(
	ensureGame: (id: number) => Promise<unknown>,
): Promise<OnboardingDeck> {
	const [movies, shows, games] = await Promise.all([
		loadMovies(),
		loadShows(),
		loadGames(),
	]);
	const deck = { movies, shows, games };
	const isPartial =
		movies.length < ONBOARDING_DECK_MOVIE_IDS.length ||
		shows.length < ONBOARDING_DECK_TV_IDS.length ||
		games.length < ONBOARDING_DECK_GAME_IDS.length;
	cached = {
		deck,
		expiresAt: Date.now() + (isPartial ? PARTIAL_DECK_TTL_MS : DECK_TTL_MS),
	};
	if (isPartial) {
		// The next reader gets the full deck; nobody waits for TMDb or IGDB here.
		void Promise.all([
			fillMissing(ONBOARDING_DECK_MOVIE_IDS, movies, ensureMovieCached),
			fillMissing(ONBOARDING_DECK_TV_IDS, shows, ensureTvCached),
			fillMissing(ONBOARDING_DECK_GAME_IDS, games, ensureGame),
		]).catch((err) => {
			console.error("[onboarding] deck fill failed", err);
		});
	}
	return deck;
}

/** The titles to rate. Same for everyone, so it is read once and kept. */
export async function loadOnboardingDeck(
	ensureGame: (id: number) => Promise<unknown>,
): Promise<OnboardingDeck> {
	if (cached && cached.expiresAt > Date.now()) return cached.deck;
	inFlight ??= buildDeck(ensureGame).finally(() => {
		inFlight = null;
	});
	return inFlight;
}
