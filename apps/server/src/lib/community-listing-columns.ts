import { game, movie, tv } from "@still/db";

/**
 * Title columns a Community row draws. Never select the whole `movie` / `tv` /
 * `game` table there: `tmdb_json` and the game payloads are ~85KB a row, which
 * made one page of 20 reviews a 3MB response.
 */
export const COMMUNITY_MOVIE_COLUMNS = {
	tmdbId: movie.tmdbId,
	title: movie.title,
	year: movie.year,
	posterPath: movie.posterPath,
	backdropPath: movie.backdropPath,
};

export const COMMUNITY_TV_COLUMNS = {
	tmdbId: tv.tmdbId,
	title: tv.title,
	year: tv.year,
	posterPath: tv.posterPath,
	backdropPath: tv.backdropPath,
};

export const COMMUNITY_GAME_COLUMNS = {
	igdbId: game.igdbId,
	title: game.title,
	year: game.year,
	coverUrl: game.coverUrl,
};
