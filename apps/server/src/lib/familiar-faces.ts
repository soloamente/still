import { db, log, movie, tv } from "@still/db";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { BoundedTtlCache } from "./bounded-ttl-cache";
import { getRealtimeRedis } from "./realtime-redis";
import { tmdbApi } from "./tmdb";

export type ListingKind = "movie" | "tv";

type PersonWork = { movies: number[]; tv: number[] };

type ListingPerson = {
	id: number;
	name: string;
	/** Character, or "Director". */
	role: string;
	profilePath: string | null;
};

export type SeenTitle = {
	kind: ListingKind;
	tmdbId: number;
	title: string;
	posterPath: string | null;
};

export type FamiliarFace = ListingPerson & {
	/** How many logged titles they worked on. */
	count: number;
	seen: SeenTitle[];
};

type TitleRef = { kind: ListingKind; tmdbId: number };
type MatchedFace = ListingPerson & { count: number; refs: TitleRef[] };

/** Leads and main supporting cast; further down, people stop recognising faces. */
const CAST_LOOKUP_COUNT = 14;
const FACES_SHOWN = 8;
const TITLES_PER_FACE = 3;
const WORK_CACHE_SECONDS = 7 * 24 * 60 * 60;
const PEOPLE_CACHE_MS = 24 * 60 * 60 * 1000;

const peopleCache = new BoundedTtlCache<ListingPerson[]>(PEOPLE_CACHE_MS, 200);
const workCache = new BoundedTtlCache<PersonWork>(
	WORK_CACHE_SECONDS * 1000,
	2000,
);

type RawCredit = { id: number; character?: string; job?: string };
type RawCredits = { cast?: RawCredit[]; crew?: RawCredit[] };

/** Chat shows and award nights: seeing someone be interviewed is not their work. */
function isAppearanceAsSelf(character: string | undefined): boolean {
	return /\b(self|himself|herself|themselves|themself)\b/i.test(
		character ?? "",
	);
}

function creditIds(credits: RawCredits | undefined): number[] {
	const acted = (credits?.cast ?? [])
		.filter((c) => !isAppearanceAsSelf(c.character))
		.map((c) => c.id);
	const directed = (credits?.crew ?? [])
		.filter((c) => c.job === "Director")
		.map((c) => c.id);
	return [...new Set([...acted, ...directed])];
}

export function compactPersonWork(person: {
	movie_credits?: RawCredits;
	tv_credits?: RawCredits;
}): PersonWork {
	return {
		movies: creditIds(person.movie_credits),
		tv: creditIds(person.tv_credits),
	};
}

/** People from this title whose other work is in the diary, most seen first. */
export function matchFamiliarFaces({
	people,
	work,
	seen,
	current,
}: {
	people: readonly ListingPerson[];
	work: ReadonlyMap<number, PersonWork>;
	seen: { movies: ReadonlySet<number>; tv: ReadonlySet<number> };
	current: TitleRef;
}): MatchedFace[] {
	const refsFor = (
		ids: readonly number[],
		kind: ListingKind,
		seenIds: ReadonlySet<number>,
	): TitleRef[] =>
		ids
			.filter(
				(id) =>
					seenIds.has(id) && !(current.kind === kind && current.tmdbId === id),
			)
			.map((tmdbId) => ({ kind, tmdbId }));

	return people
		.map((person) => {
			const theirs = work.get(person.id) ?? { movies: [], tv: [] };
			const refs = [
				...refsFor(theirs.movies, "movie", seen.movies),
				...refsFor(theirs.tv, "tv", seen.tv),
			];
			return { ...person, count: refs.length, refs };
		})
		.filter((person) => person.count > 0)
		.toSorted((a, b) => b.count - a.count);
}

/** Shows list characters under `roles`, one per part played across the seasons. */
function characterName(credit: {
	character?: string;
	roles?: { character?: string }[];
}): string {
	return credit.character?.trim() || credit.roles?.[0]?.character?.trim() || "";
}

async function loadPeople(
	kind: ListingKind,
	tmdbId: number,
): Promise<ListingPerson[]> {
	const key = `${kind}:${tmdbId}`;
	const cached = peopleCache.get(key);
	if (cached) return cached;

	const credits =
		kind === "movie"
			? await tmdbApi.movieCredits(tmdbId)
			: await tmdbApi.tvAggregateCredits(tmdbId);
	const directors = (credits.crew ?? [])
		.filter((c) => c.job === "Director")
		.slice(0, 2)
		.map((c) => ({ ...c, role: "Director" }));
	const cast = (credits.cast ?? [])
		.slice(0, CAST_LOOKUP_COUNT)
		.map((c) => ({ ...c, role: characterName(c) }));

	const byId = new Map<number, ListingPerson>();
	for (const person of [...directors, ...cast]) {
		if (byId.has(person.id)) continue;
		byId.set(person.id, {
			id: person.id,
			name: person.name,
			role: person.role,
			profilePath: person.profile_path ?? null,
		});
	}
	const people = [...byId.values()];
	peopleCache.set(key, people);
	return people;
}

async function loadPersonWork(personId: number): Promise<PersonWork | null> {
	const key = `sense:person-work:v1:${personId}`;
	const remembered = workCache.get(key);
	if (remembered) return remembered;

	const redis = getRealtimeRedis();
	try {
		const cached = await redis?.get<PersonWork>(key).catch(() => null);
		const work =
			cached ?? compactPersonWork(await tmdbApi.personCredits(personId));
		workCache.set(key, work);
		if (!cached) {
			void redis
				?.set(key, work, { ex: WORK_CACHE_SECONDS })
				.catch((err) => console.warn("[familiar-faces] cache write", err));
		}
		return work;
	} catch (err) {
		// One missing person should not hide the others.
		console.warn("[familiar-faces] person credits failed", personId, err);
		return null;
	}
}

async function loadSeenIds(userId: string) {
	const rows = await db
		.selectDistinct({ movieId: log.movieId, tvId: log.tvId })
		.from(log)
		.where(and(eq(log.userId, userId), isNull(log.removedAt)));
	return {
		movies: new Set(rows.flatMap((r) => (r.movieId ? [r.movieId] : []))),
		tv: new Set(rows.flatMap((r) => (r.tvId ? [r.tvId] : []))),
	};
}

async function loadTitles(
	refs: readonly TitleRef[],
): Promise<Map<string, SeenTitle>> {
	const ids = (kind: ListingKind) => [
		...new Set(refs.filter((r) => r.kind === kind).map((r) => r.tmdbId)),
	];
	const movieIds = ids("movie");
	const tvIds = ids("tv");
	const [movies, shows] = await Promise.all([
		movieIds.length
			? db
					.select({
						tmdbId: movie.tmdbId,
						title: movie.title,
						posterPath: movie.posterPath,
					})
					.from(movie)
					.where(inArray(movie.tmdbId, movieIds))
			: [],
		tvIds.length
			? db
					.select({
						tmdbId: tv.tmdbId,
						title: tv.title,
						posterPath: tv.posterPath,
					})
					.from(tv)
					.where(inArray(tv.tmdbId, tvIds))
			: [],
	]);
	return new Map<string, SeenTitle>([
		...movies.map(
			(m) => [`movie:${m.tmdbId}`, { kind: "movie", ...m }] as const,
		),
		...shows.map((s) => [`tv:${s.tmdbId}`, { kind: "tv", ...s }] as const),
	]);
}

/** "Where do I know them from?", answered from the viewer's own diary. */
export async function fetchFamiliarFaces(
	userId: string,
	kind: ListingKind,
	tmdbId: number,
): Promise<{ people: FamiliarFace[] }> {
	const seen = await loadSeenIds(userId);
	if (seen.movies.size + seen.tv.size === 0) return { people: [] };

	const people = await loadPeople(kind, tmdbId);
	const loaded = await Promise.all(
		people.map(async (p) => [p.id, await loadPersonWork(p.id)] as const),
	);
	const work = new Map(
		loaded.flatMap(([id, w]) => (w ? [[id, w] as const] : [])),
	);

	const faces = matchFamiliarFaces({
		people,
		work,
		seen,
		current: { kind, tmdbId },
	}).slice(0, FACES_SHOWN);
	const titles = await loadTitles(faces.flatMap((f) => f.refs));

	return {
		people: faces.map(({ refs, ...face }) => ({
			...face,
			seen: refs
				.flatMap((r) => titles.get(`${r.kind}:${r.tmdbId}`) ?? [])
				.toSorted((a, b) => Number(!a.posterPath) - Number(!b.posterPath))
				.slice(0, TITLES_PER_FACE),
		})),
	};
}
