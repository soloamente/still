import { ADULT_KEYWORD_IDS } from "./adult-only-discover";
import { cachedRead, cacheRedis } from "./redis-cache";

/**
 * Films and shows that TMDb editors keyword as softcore, pink film, hentai or
 * porn. Many older ones carry neither the `adult` nor the `softcore` flag, and
 * search rows do not include keywords, so the ids are listed once and kept.
 */
const SHARED_TTL_SEC = 3 * 24 * 60 * 60;
const MEMORY_TTL_MS = 12 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 5 * 60 * 1000;
/** Pages asked for at once: the full film list takes a few seconds. */
const PAGES_AT_ONCE = 20;
/** TMDb refuses discover pages past this. */
const LAST_DISCOVER_PAGE = 500;

type ListingKind = "movie" | "tv";
type AdultTitlesPage = { ids: number[]; totalPages: number };
type FetchAdultTitlesPage = (
	kind: ListingKind,
	page: number,
) => Promise<AdultTitlesPage>;

async function loadAllIds(
	kind: ListingKind,
	fetchPage: FetchAdultTitlesPage,
): Promise<number[]> {
	const first = await fetchPage(kind, 1);
	const lastPage = Math.min(first.totalPages, LAST_DISCOVER_PAGE);
	const ids = new Set(first.ids);
	for (let from = 2; from <= lastPage; from += PAGES_AT_ONCE) {
		const count = Math.min(PAGES_AT_ONCE, lastPage - from + 1);
		const pages = await Promise.all(
			Array.from({ length: count }, (_, index) =>
				fetchPage(kind, from + index),
			),
		);
		for (const id of pages.flatMap((page) => page.ids)) ids.add(id);
	}
	return [...ids];
}

export function createAdultKeywordTitles(
	fetchPage: FetchAdultTitlesPage,
	now: () => number = Date.now,
	readShared: (
		kind: ListingKind,
		load: () => Promise<number[]>,
	) => Promise<number[]> = (_kind, load) => load(),
) {
	const memory = new Map<
		ListingKind,
		{ expiresAt: number; ids: Promise<ReadonlySet<number>> }
	>();

	const load = async (kind: ListingKind): Promise<ReadonlySet<number>> => {
		try {
			return new Set(await readShared(kind, () => loadAllIds(kind, fetchPage)));
		} catch (error) {
			// Search still has the flags to go by; ask again in a few minutes.
			console.error(`[adult-keyword-titles] ${kind} list unavailable`, error);
			memory.set(kind, {
				expiresAt: now() + RETRY_AFTER_FAILURE_MS,
				ids: Promise.resolve(new Set()),
			});
			return new Set();
		}
	};

	return {
		ids(kind: ListingKind): Promise<ReadonlySet<number>> {
			const held = memory.get(kind);
			if (held && held.expiresAt > now()) return held.ids;
			const ids = load(kind);
			memory.set(kind, { expiresAt: now() + MEMORY_TTL_MS, ids });
			return ids;
		},
	};
}

const adultKeywordTitles = createAdultKeywordTitles(
	async (kind, page) => {
		// Imported here so tests of this file need no server environment.
		const { tmdbApi } = await import("./tmdb");
		const options = { withAnyKeywords: ADULT_KEYWORD_IDS };
		const data =
			kind === "movie"
				? await tmdbApi.discoverMovies(page, options)
				: await tmdbApi.discoverTv(page, options);
		return {
			ids: data.results.map((row) => row.id),
			totalPages: data.total_pages,
		};
	},
	Date.now,
	async (kind, load) =>
		cachedRead(
			await cacheRedis(),
			`sense:adult-keyword-titles:v1:${kind}`,
			SHARED_TTL_SEC,
			load,
		),
);

/** Ids of films or shows whose TMDb keywords say they are adult. */
export function readAdultKeywordTitleIds(
	kind: ListingKind,
): Promise<ReadonlySet<number>> {
	return adultKeywordTitles.ids(kind);
}
