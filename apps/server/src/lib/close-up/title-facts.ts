import { cachedRead, cacheRedis } from "../redis-cache";
import type { CloseUpMedium, NamedFact, TitleFacts } from "./clues";

const CAST_LIMIT = 10;
const FACTS_TTL_SEC = 7 * 24 * 60 * 60;

type Named = { id: number; name: string };

type MovieInput = {
	id: number;
	title: string;
	release_date?: string | null;
	genres?: Named[];
	credits?: { cast: Named[]; crew: (Named & { job?: string })[] };
};

type TvInput = {
	id: number;
	name: string;
	first_air_date?: string | null;
	genres?: Named[];
	created_by?: Named[];
	credits?: { cast: Named[] };
};

type GameInput = {
	id: number;
	name: string;
	first_release_date?: number | null;
	version_parent?: number | null;
	genres?: Named[];
	involved_companies?: {
		company?: Named;
		developer?: boolean;
		publisher?: boolean;
	}[];
};

/** Unique by id. Null when there is nothing, so the clue says "Unknown". */
function facts(rows: readonly Named[] | undefined): NamedFact[] | null {
	const byId = new Map<string, NamedFact>();
	for (const row of rows ?? []) {
		const id = String(row.id);
		if (!byId.has(id)) byId.set(id, { id, name: row.name });
	}
	return byId.size > 0 ? [...byId.values()] : null;
}

function yearOf(date: string | null | undefined): number | null {
	const year = Number(date?.slice(0, 4));
	return Number.isInteger(year) && year > 0 ? year : null;
}

export function factsFromMovie(movie: MovieInput): TitleFacts {
	const directors = (movie.credits?.crew ?? []).filter(
		(person) => person.job === "Director",
	);
	const cast = (movie.credits?.cast ?? []).slice(0, CAST_LIMIT);
	return {
		id: movie.id,
		title: movie.title,
		year: yearOf(movie.release_date),
		genres: facts(movie.genres),
		people: facts([...directors, ...cast]),
	};
}

export function factsFromTv(show: TvInput): TitleFacts {
	const cast = (show.credits?.cast ?? []).slice(0, CAST_LIMIT);
	return {
		id: show.id,
		title: show.name,
		year: yearOf(show.first_air_date),
		genres: facts(show.genres),
		people: facts([...(show.created_by ?? []), ...cast]),
	};
}

export function factsFromGame(game: GameInput): TitleFacts {
	const makers = (game.involved_companies ?? []).flatMap((row) =>
		row.company && (row.developer || row.publisher) ? [row.company] : [],
	);
	return {
		id: game.id,
		title: game.name,
		year: game.first_release_date
			? new Date(game.first_release_date * 1000).getUTCFullYear()
			: null,
		genres: facts(game.genres),
		people: facts(makers),
	};
}

async function fetchGame(id: number): Promise<GameInput | null> {
	const { postIgdb } = await import("../../routes/games");
	const rows = (await postIgdb(
		"games",
		`fields name,first_release_date,version_parent,genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher; where id = ${id};`,
	)) as GameInput[] | null;
	return rows?.[0] ?? null;
}

async function fetchFacts(
	medium: CloseUpMedium,
	id: number,
): Promise<TitleFacts | null> {
	if (medium === "game") {
		const game = await fetchGame(id);
		if (!game) return null;
		// A special edition counts as its main game.
		const main = game.version_parent
			? await fetchGame(game.version_parent)
			: game;
		return main ? factsFromGame(main) : null;
	}
	const { tmdbApi } = await import("../tmdb");
	const options = { language: "en-US" };
	return medium === "movie"
		? factsFromMovie(await tmdbApi.movieDetail(id, options))
		: factsFromTv((await tmdbApi.tvDetail(id, options)) as TvInput);
}

/** Well inside the round lock, so a hung lookup cannot outlive it. */
const LOOKUP_MS = 10_000;

export async function withDeadline<T>(
	work: Promise<T>,
	ms: number,
): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("Lookup timed out")), ms);
	});
	try {
		return await Promise.race([work, deadline]);
	} finally {
		clearTimeout(timer);
	}
}

/** Null when the title's details cannot be loaded. The caller must not use up a try. */
export async function loadTitleFacts(
	medium: CloseUpMedium,
	id: number,
): Promise<TitleFacts | null> {
	try {
		return await withDeadline(
			cachedRead(
				await cacheRedis(),
				`sense:close-up:facts:v1:${medium}:${id}`,
				FACTS_TTL_SEC,
				() => fetchFacts(medium, id),
			),
			LOOKUP_MS,
		);
	} catch (error) {
		console.error("[close-up] title facts failed", { medium, id, error });
		return null;
	}
}
