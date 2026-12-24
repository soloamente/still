import { BoundedTtlCache } from "./bounded-ttl-cache";
import {
	type GameCredits,
	IGDB_CHARACTER_FIELDS,
	type IgdbCharacterRow,
	mapIgdbCharacters,
	mergeGameCredits,
} from "./game-credits-merge";
import type { IgdbPost } from "./game-detail-extras";
import {
	IGDB_MEDIA_FIELDS,
	type IgdbMediaPayload,
	mapIgdbMedia,
} from "./game-igdb-media";
import { fetchSteamAppDetails } from "./game-steam-fetch";
import {
	type GameMedia,
	mapSteamMedia,
	type SteamMediaPayload,
} from "./game-steam-media";
import {
	parseWikidataCredits,
	wikidataCreditsQuery,
} from "./game-wikidata-credits";
import { cachedRead, cacheRedis } from "./redis-cache";
import { fetchWikidataJson } from "./wikidata-sparql";

const TTL_SEC = 24 * 60 * 60;
/** The credits query joins voice statements across dubs; Wikidata can take ~5–10s cold. Cached a day after. */
const WIKIDATA_TIMEOUT_MS = 20_000;
const IGDB_RETRY_MS = 400;
/** Generic agent — no patron data leaves the server. */
const WIKIDATA_USER_AGENT = "Sense/1.0 (game detail credits)";

type SteamDetails = (steamAppId: number) => Promise<SteamMediaPayload | null>;
type WikidataGet = (query: string) => Promise<unknown | null>;

export async function loadGameMedia(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
	steamDetails: SteamDetails;
}): Promise<GameMedia> {
	if (input.steamAppId != null) {
		const details = await input.steamDetails(input.steamAppId);
		if (!details)
			throw new Error(`Steam media for app ${input.steamAppId} unavailable`);
		return mapSteamMedia(details);
	}
	const rows = (await input.igdb(
		"games",
		`fields ${IGDB_MEDIA_FIELDS}; where id = ${input.igdbId};`,
	)) as IgdbMediaPayload[] | null;
	if (rows == null)
		throw new Error(`IGDB media for game ${input.igdbId} unavailable`);
	return mapIgdbMedia(rows[0] ?? {});
}

type TmdbProfile = (tmdbPersonId: number) => Promise<string | null>;

const TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

/** Prefer TMDb headshots (most voice actors lack a Commons photo); keep Commons as fallback. */
export async function withTmdbPortraits(
	credits: GameCredits,
	profile: TmdbProfile,
): Promise<GameCredits> {
	const ids = new Set<number>();
	for (const entry of credits.cast) {
		if (entry.actor?.tmdbPersonId != null) ids.add(entry.actor.tmdbPersonId);
	}
	for (const entry of credits.crew) {
		if (entry.tmdbPersonId != null) ids.add(entry.tmdbPersonId);
	}
	const paths = new Map<number, string>();
	await Promise.all(
		[...ids].map(async (id) => {
			const path = await profile(id).catch(() => null);
			if (path && /^\/[\w.-]+$/.test(path))
				paths.set(id, `${TMDB_PROFILE_BASE}${path}`);
		}),
	);
	const portrait = <
		T extends { imageUrl: string | null; tmdbPersonId: number | null },
	>(
		person: T,
	): T =>
		person.tmdbPersonId != null && paths.has(person.tmdbPersonId)
			? {
					...person,
					imageUrl: paths.get(person.tmdbPersonId) ?? person.imageUrl,
				}
			: person;
	return {
		cast: credits.cast.map((entry) =>
			entry.actor ? { ...entry, actor: portrait(entry.actor) } : entry,
		),
		crew: credits.crew.map(portrait),
	};
}

/** Wikidata is down: IGDB's characters are still worth showing, uncached. */
export class WikidataCreditsUnavailable extends Error {
	constructor(
		igdbId: number,
		readonly igdbOnly: GameCredits,
	) {
		super(`Wikidata credits for game ${igdbId} unavailable`);
		this.name = "WikidataCreditsUnavailable";
	}
}

export async function loadGameCredits(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
	wikidata: WikidataGet;
	tmdbProfile?: TmdbProfile;
}): Promise<GameCredits> {
	const igdbOnce = () =>
		Promise.all([
			input.igdb(
				"characters",
				`fields ${IGDB_CHARACTER_FIELDS}; where games = (${input.igdbId}); limit 60;`,
			),
			// The slug is only needed to find the game on Wikidata without a Steam id.
			input.steamAppId == null
				? input.igdb("games", `fields slug; where id = ${input.igdbId};`)
				: Promise.resolve([]),
		]);
	let [characterRows, slugRows] = await igdbOnce();
	if (characterRows == null || slugRows == null) {
		// The page fires extras, media and credits together; IGDB's 4 req/s limit
		// can reject one of them. One short retry clears that burst.
		await new Promise((resolve) => setTimeout(resolve, IGDB_RETRY_MS));
		[characterRows, slugRows] = await igdbOnce();
	}
	if (characterRows == null || slugRows == null) {
		throw new Error(`IGDB characters for game ${input.igdbId} unavailable`);
	}
	const slug = (slugRows as { slug?: string }[])[0]?.slug ?? null;
	const query = wikidataCreditsQuery({
		steamAppId: input.steamAppId,
		igdbSlug: slug,
	});
	const wikidata = query
		? parseWikidataCredits(await input.wikidata(query))
		: { cast: [], crew: [] };
	const characters = mapIgdbCharacters(characterRows as IgdbCharacterRow[]);
	if (!wikidata) {
		throw new WikidataCreditsUnavailable(
			input.igdbId,
			mergeGameCredits({ cast: [], crew: [] }, characters),
		);
	}
	const merged = mergeGameCredits(wikidata, characters);
	return input.tmdbProfile
		? withTmdbPortraits(merged, input.tmdbProfile)
		: merged;
}

const getWikidata: WikidataGet = (query) =>
	fetchWikidataJson(query, {
		userAgent: WIKIDATA_USER_AGENT,
		timeoutMs: WIKIDATA_TIMEOUT_MS,
	});

const mediaMemory = new BoundedTtlCache<GameMedia>(TTL_SEC * 1000, 500);
const creditsMemory = new BoundedTtlCache<GameCredits>(TTL_SEC * 1000, 500);

async function cached<T>(
	memory: BoundedTtlCache<T>,
	key: string,
	label: string,
	loader: () => Promise<T>,
	/** A partial answer for this request only; never cached. */
	fallback: (error: unknown) => T | null = () => null,
): Promise<T | null> {
	const hit = memory.get(key);
	if (hit) return hit;
	try {
		const value = await cachedRead(await cacheRedis(), key, TTL_SEC, loader);
		memory.set(key, value);
		return value;
	} catch (error) {
		console.error(`[games] ${label}`, error);
		return fallback(error);
	}
}

type FetchInput = { igdbId: number; steamAppId: number | null; igdb: IgdbPost };

/** Day-cached; `null` on an outage (the route answers 503, the page hides the section). */
export function fetchGameMedia(input: FetchInput): Promise<GameMedia | null> {
	return cached(
		mediaMemory,
		`sense:game-media:v1:${input.igdbId}:${input.steamAppId ?? ""}`,
		`media ${input.igdbId}`,
		() =>
			loadGameMedia({
				...input,
				steamDetails: (appId) => fetchSteamAppDetails(appId, "us"),
			}),
	);
}

export function fetchGameCredits(
	input: FetchInput,
): Promise<GameCredits | null> {
	return cached(
		creditsMemory,
		`sense:game-credits:v7:${input.igdbId}:${input.steamAppId ?? ""}`,
		`credits ${input.igdbId}`,
		() =>
			loadGameCredits({
				...input,
				wikidata: getWikidata,
				tmdbProfile: async (id) => {
					// Lazy: `./tmdb` validates env on import, which the pure loader tests must not need.
					const { tmdbApi } = await import("./tmdb");
					return (await tmdbApi.personProfile(id))?.profile_path ?? null;
				},
			}),
		(error) =>
			error instanceof WikidataCreditsUnavailable &&
			error.igdbOnly.cast.length > 0
				? error.igdbOnly
				: null,
	);
}
