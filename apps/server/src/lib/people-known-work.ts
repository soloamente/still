import { BoundedTtlCache } from "./bounded-ttl-cache";
import type { PeopleSearchRow } from "./people-search-row";
import {
	castCreditProminence,
	crewCreditProminence,
} from "./person-credit-prominence";
import { type TmdbFetchOptions, type TmdbPersonDetail, tmdbImg } from "./tmdb";

type KnownWork = Pick<
	PeopleSearchRow,
	"knownForDepartment" | "knownForTitles" | "knownForPosterUrls"
>;

type RankedTitle = {
	key: string;
	title: string;
	posterPath: string | null;
	prominence: number;
};

const KNOWN_TITLE_LIMIT = 3;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_PEOPLE = 500;
/** Search opens on this list: better a face without posters than a slow list. */
const LOOKUP_BUDGET_MS = 1500;

type Credit = {
	id: number;
	title?: string;
	name?: string;
	adult?: boolean;
	poster_path?: string | null;
};

function rankCredits<T extends Credit>(
	kind: "movie" | "tv",
	credits: readonly T[] | undefined,
	prominenceOf: (credit: T) => number,
): RankedTitle[] {
	return (credits ?? []).flatMap((credit) => {
		const title = (credit.title ?? credit.name)?.trim();
		const prominence = prominenceOf(credit);
		if (!title || credit.adult || prominence <= 0) return [];
		return [
			{
				key: `${kind}:${credit.id}`,
				title,
				posterPath: credit.poster_path ?? null,
				prominence,
			},
		];
	});
}

/** The few titles someone is best known for, in the job they are known for. */
export function pickKnownWork(person: TmdbPersonDetail): KnownWork {
	const cast = [
		...rankCredits("movie", person.movie_credits?.cast, castCreditProminence),
		...rankCredits("tv", person.tv_credits?.cast, castCreditProminence),
	];
	const crew = [
		...rankCredits("movie", person.movie_credits?.crew, crewCreditProminence),
		...rankCredits("tv", person.tv_credits?.crew, crewCreditProminence),
	];
	const isActor = (person.known_for_department ?? "Acting") === "Acting";
	const [main, other] = isActor ? [cast, crew] : [crew, cast];
	const seen = new Set<string>();
	const titles = (main.length > 0 ? main : other)
		.toSorted((a, b) => b.prominence - a.prominence)
		.filter(({ key }) => !seen.has(key) && seen.add(key))
		.slice(0, KNOWN_TITLE_LIMIT);
	return {
		knownForDepartment: person.known_for_department ?? null,
		knownForTitles: titles.map((title) => title.title),
		knownForPosterUrls: titles.flatMap(
			(title) => tmdbImg.poster(title.posterPath, "w185") ?? [],
		),
	};
}

/**
 * Adds known-for titles and posters to rows that have none. Search traffic rows
 * store only a name and a photo. Lookups that miss the time limit still finish
 * into the cache, so the next open has them.
 */
export function createKnownWorkFiller(
	loadPerson: (
		id: number,
		fetchOpts: TmdbFetchOptions,
	) => Promise<TmdbPersonDetail>,
	budgetMs = LOOKUP_BUDGET_MS,
) {
	const cache = new BoundedTtlCache<KnownWork>(CACHE_TTL_MS, CACHE_MAX_PEOPLE);

	return async function fillKnownWork(
		rows: readonly PeopleSearchRow[],
		fetchOpts: TmdbFetchOptions,
	): Promise<PeopleSearchRow[]> {
		const cacheKey = (id: number) => `${id}:${fetchOpts.language ?? "en-US"}`;
		const missing = rows.filter(
			(row) => !row.knownForPosterUrls?.length && !cache.get(cacheKey(row.id)),
		);
		if (missing.length > 0) {
			const lookups = missing.map(async ({ id }) => {
				try {
					cache.set(
						cacheKey(id),
						pickKnownWork(await loadPerson(id, fetchOpts)),
					);
				} catch (err) {
					console.error("[people] known work lookup failed", { id, err });
				}
			});
			let timer: ReturnType<typeof setTimeout> | undefined;
			await Promise.race([
				Promise.all(lookups),
				new Promise((resolve) => {
					timer = setTimeout(resolve, budgetMs);
				}),
			]);
			clearTimeout(timer);
		}
		return rows.map((row) => {
			if (row.knownForPosterUrls?.length) return row;
			return { ...row, ...cache.get(cacheKey(row.id)) };
		});
	};
}
