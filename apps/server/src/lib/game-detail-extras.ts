import { BoundedTtlCache } from "./bounded-ttl-cache";
import {
	type GameFacts,
	IGDB_FACTS_FIELDS,
	type IgdbFactsPayload,
	mapGameFacts,
	uniqueNames,
} from "./game-igdb-facts";
import { cachedRead, cacheRedis } from "./redis-cache";

/**
 * Game Info-tab extras that change rarely: IGDB (modes, critic score, series,
 * DLC, similar games, facts) and Steam (Metacritic, review summary).
 * Awards load on their own (`game-awards.ts`) because Wikidata is slow.
 */

const EXTRAS_TTL_SEC = 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 8000;

export type GameRelatedGame = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

export type GameSeriesEntry = GameRelatedGame & { isCurrent: boolean };

export type GameMultiplayer = {
	onlineCoop: boolean;
	localCoop: boolean;
	splitscreen: boolean;
	lanCoop: boolean;
	dropIn: boolean;
	campaignCoop: boolean;
	/** Most players online (competitive or co-op), when IGDB knows. */
	onlineMax: number | null;
	/** Most players on one console/PC. */
	localMax: number | null;
};

export type GameCriticScores = {
	metacritic: { score: number; url: string | null } | null;
	/** IGDB's average of press reviews (0–100). */
	critics: { score: number; count: number } | null;
	/** IGDB player rating (0–100). */
	players: { score: number; count: number } | null;
	/** Steam's own verdict, e.g. "Very Positive". */
	steam: { label: string; positivePercent: number; total: number } | null;
};

export type GameDetailExtras = {
	modes: string[];
	perspectives: string[];
	multiplayer: GameMultiplayer | null;
	critics: GameCriticScores;
	facts: GameFacts;
	/** IGDB's own picks, closest first. */
	similar: GameRelatedGame[];
	series: { name: string; games: GameSeriesEntry[] } | null;
	related: {
		expansions: GameRelatedGame[];
		dlcs: GameRelatedGame[];
		standalone: GameRelatedGame[];
		remakes: GameRelatedGame[];
		remasters: GameRelatedGame[];
	};
};

type IgdbRef = {
	id?: number;
	name?: string | null;
	first_release_date?: number | null;
	cover?: { image_id?: string | null } | null;
};

type IgdbSimilarRef = IgdbRef & { themes?: { name?: string | null }[] };

type IgdbMultiplayerMode = {
	campaigncoop?: boolean;
	dropin?: boolean;
	lancoop?: boolean;
	offlinecoop?: boolean;
	offlinecoopmax?: number;
	offlinemax?: number;
	onlinecoop?: boolean;
	onlinecoopmax?: number;
	onlinemax?: number;
	splitscreen?: boolean;
};

export type IgdbExtrasPayload = IgdbFactsPayload & {
	game_modes?: { name?: string | null }[];
	player_perspectives?: { name?: string | null }[];
	multiplayer_modes?: IgdbMultiplayerMode[];
	aggregated_rating?: number | null;
	aggregated_rating_count?: number | null;
	rating?: number | null;
	rating_count?: number | null;
	collections?: { id?: number; name?: string | null }[];
	dlcs?: IgdbRef[];
	expansions?: IgdbRef[];
	standalone_expansions?: IgdbRef[];
	remakes?: IgdbRef[];
	remasters?: IgdbRef[];
	similar_games?: IgdbSimilarRef[];
};

const RELATED_FIELDS = ["name", "cover.image_id", "first_release_date"];
const RELATED_KEYS = [
	"dlcs",
	"expansions",
	"standalone_expansions",
	"remakes",
	"remasters",
] as const;

/** One IGDB `games` query for everything on the Info tab. */
export const IGDB_EXTRAS_FIELDS = [
	"game_modes.name",
	"player_perspectives.name",
	"multiplayer_modes.campaigncoop",
	"multiplayer_modes.dropin",
	"multiplayer_modes.lancoop",
	"multiplayer_modes.offlinecoop",
	"multiplayer_modes.offlinecoopmax",
	"multiplayer_modes.offlinemax",
	"multiplayer_modes.onlinecoop",
	"multiplayer_modes.onlinecoopmax",
	"multiplayer_modes.onlinemax",
	"multiplayer_modes.splitscreen",
	"aggregated_rating",
	"aggregated_rating_count",
	"rating",
	"rating_count",
	"collections.name",
	...IGDB_FACTS_FIELDS,
	...RELATED_FIELDS.map((field) => `similar_games.${field}`),
	"similar_games.themes.name",
	...RELATED_KEYS.flatMap((key) =>
		RELATED_FIELDS.map((field) => `${key}.${field}`),
	),
].join(",");

function igdbCoverUrl(imageId: string | null | undefined): string | null {
	const id = imageId?.trim();
	return id
		? `https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${id}.jpg`
		: null;
}

function yearFromUnix(seconds: number | null | undefined): number | null {
	if (seconds == null || !Number.isFinite(seconds)) return null;
	return new Date(seconds * 1000).getUTCFullYear();
}

function toRelatedGame(ref: IgdbRef): GameRelatedGame | null {
	const title = ref.name?.trim();
	if (typeof ref.id !== "number" || !title) return null;
	return {
		igdbId: ref.id,
		title,
		year: yearFromUnix(ref.first_release_date),
		coverUrl: igdbCoverUrl(ref.cover?.image_id),
	};
}

export function mapIgdbRelated(
	refs: readonly IgdbRef[] | undefined,
): GameRelatedGame[] {
	return (
		(refs ?? [])
			.map(toRelatedGame)
			.filter((game): game is GameRelatedGame => game != null)
			// Oldest first reads as a timeline; undated entries last.
			.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
	);
}

/**
 * Similar games in IGDB's order. The result is cached for everyone, so erotic
 * titles are dropped here instead of per viewer. A game without art is skipped.
 */
export function mapIgdbSimilar(
	refs: readonly IgdbSimilarRef[] | undefined,
): GameRelatedGame[] {
	return (refs ?? [])
		.filter((ref) => !ref.themes?.some((theme) => theme.name === "Erotic"))
		.map(toRelatedGame)
		.filter((game): game is GameRelatedGame => game?.coverUrl != null);
}

function maxOf(values: (number | undefined)[]): number | null {
	const numbers = values.filter(
		(value): value is number => typeof value === "number" && value > 1,
	);
	return numbers.length ? Math.max(...numbers) : null;
}

export function mapIgdbMultiplayer(
	modes: readonly IgdbMultiplayerMode[] | undefined,
): GameMultiplayer | null {
	if (!modes?.length) return null;
	const any = (key: keyof IgdbMultiplayerMode) =>
		modes.some((mode) => mode[key] === true);
	const result: GameMultiplayer = {
		onlineCoop: any("onlinecoop"),
		localCoop: any("offlinecoop"),
		splitscreen: any("splitscreen"),
		lanCoop: any("lancoop"),
		dropIn: any("dropin"),
		campaignCoop: any("campaigncoop"),
		onlineMax: maxOf(
			modes.flatMap((mode) => [mode.onlinemax, mode.onlinecoopmax]),
		),
		localMax: maxOf(
			modes.flatMap((mode) => [mode.offlinemax, mode.offlinecoopmax]),
		),
	};
	const hasAnything =
		Object.values(result).some((value) => value === true) ||
		result.onlineMax != null ||
		result.localMax != null;
	return hasAnything ? result : null;
}

function score(
	value: number | null | undefined,
	count: number | null | undefined,
): { score: number; count: number } | null {
	if (value == null || !Number.isFinite(value) || !count) return null;
	return { score: Math.round(value), count };
}

/** Steam `appreviews?json=1&num_per_page=0` → overall verdict. */
export function parseSteamReviewSummary(
	json: unknown,
): GameCriticScores["steam"] {
	const summary = (json as { query_summary?: Record<string, unknown> } | null)
		?.query_summary;
	const total = Number(summary?.total_reviews);
	const positive = Number(summary?.total_positive);
	const label =
		typeof summary?.review_score_desc === "string"
			? summary.review_score_desc.trim()
			: "";
	if (!label || !Number.isFinite(total) || total <= 0) return null;
	// Too few reviews: Steam says "3 user reviews" instead of a verdict.
	if (/user reviews?/i.test(label)) return null;
	return {
		label,
		positivePercent: Math.round((positive / total) * 100),
		total,
	};
}

/** Steam `appdetails?filters=metacritic` → score and review link. */
export function parseSteamMetacritic(
	json: unknown,
	appId: number,
): GameCriticScores["metacritic"] {
	const data = (
		json as Record<
			string,
			{ data?: { metacritic?: { score?: number; url?: string } } }
		> | null
	)?.[String(appId)]?.data?.metacritic;
	if (typeof data?.score !== "number" || data.score <= 0) return null;
	return {
		score: data.score,
		url:
			typeof data.url === "string" && data.url.startsWith("https://")
				? data.url
				: null,
	};
}

async function getJson(
	url: URL | string,
	init?: RequestInit,
): Promise<unknown> {
	try {
		const res = await fetch(url, {
			...init,
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		if (!res.ok) return null;
		return await res.json();
	} catch {
		return null;
	}
}

async function fetchSteamMetacritic(
	steamAppId: number,
): Promise<GameCriticScores["metacritic"]> {
	const details = await getJson(
		`https://store.steampowered.com/api/appdetails?appids=${steamAppId}&filters=metacritic`,
	);
	return parseSteamMetacritic(details, steamAppId);
}

const STEAM_VERDICT_TTL_MS = 6 * 60 * 60 * 1000;
const STEAM_VERDICT_RETRY_MS = 15 * 60 * 1000;
const steamVerdictMemory = new BoundedTtlCache<{
	at: number;
	value: GameCriticScores["steam"];
	failed: boolean;
}>(STEAM_VERDICT_TTL_MS, 1000);

/**
 * Steam's review verdict, kept apart from the day-long extras cache: Steam
 * sometimes redirects this endpoint, and a miss should retry soon.
 */
async function fetchSteamReviewVerdict(
	steamAppId: number,
): Promise<GameCriticScores["steam"]> {
	const key = String(steamAppId);
	const hit = steamVerdictMemory.get(key);
	if (hit && (!hit.failed || Date.now() - hit.at < STEAM_VERDICT_RETRY_MS)) {
		return hit.value;
	}
	const json = await getJson(
		`https://store.steampowered.com/appreviews/${steamAppId}?json=1&language=all&purchase_type=all&num_per_page=0`,
	);
	const value = parseSteamReviewSummary(json);
	steamVerdictMemory.set(key, { at: Date.now(), value, failed: json == null });
	return value;
}

export type IgdbPost = (path: string, body: string) => Promise<unknown | null>;

const IGDB_RETRY_MS = 400;

/**
 * The page asks for extras, awards, media and credits together, and IGDB allows
 * four requests a second. One short retry clears a rejected burst.
 */
export async function igdbWithRetry(
	igdb: IgdbPost,
	path: string,
	body: string,
): Promise<unknown | null> {
	const first = await igdb(path, body);
	if (first != null) return first;
	await new Promise((resolve) => setTimeout(resolve, IGDB_RETRY_MS));
	return igdb(path, body);
}

/** Main games in the same IGDB collection (the series), oldest first. */
async function fetchSeries(
	igdb: IgdbPost,
	collection: { id?: number; name?: string | null } | undefined,
	currentId: number,
): Promise<GameDetailExtras["series"]> {
	if (typeof collection?.id !== "number") return null;
	const rows = (await igdb(
		"games",
		`fields name,cover.image_id,first_release_date; where collections = (${collection.id}) & game_type = (0,8,9); sort first_release_date asc; limit 40;`,
	)) as IgdbRef[] | null;
	const games: GameSeriesEntry[] = mapIgdbRelated(rows ?? []).map((game) => ({
		...game,
		isCurrent: game.igdbId === currentId,
	}));
	// A series of one is just this game.
	if (games.filter((game) => !game.isCurrent).length === 0) return null;
	return { name: collection.name?.trim() || "Series", games };
}

async function loadGameDetailExtras(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
}): Promise<GameDetailExtras> {
	const rows = (await igdbWithRetry(
		input.igdb,
		"games",
		`fields ${IGDB_EXTRAS_FIELDS}; where id = ${input.igdbId};`,
	)) as IgdbExtrasPayload[] | null;
	if (rows == null) {
		// Throw so an IGDB outage is not cached for a day as "nothing".
		throw new Error(`IGDB extras for game ${input.igdbId} unavailable`);
	}
	const payload = rows[0] ?? {};
	const [series, metacritic] = await Promise.all([
		fetchSeries(input.igdb, payload.collections?.[0], input.igdbId),
		input.steamAppId != null
			? fetchSteamMetacritic(input.steamAppId)
			: Promise.resolve(null),
	]);
	return {
		modes: uniqueNames(payload.game_modes),
		perspectives: uniqueNames(payload.player_perspectives),
		multiplayer: mapIgdbMultiplayer(payload.multiplayer_modes),
		critics: {
			metacritic,
			critics: score(
				payload.aggregated_rating,
				payload.aggregated_rating_count,
			),
			players: score(payload.rating, payload.rating_count),
			// Filled per request — see fetchSteamReviewVerdict.
			steam: null,
		},
		facts: mapGameFacts(payload),
		similar: mapIgdbSimilar(payload.similar_games),
		series,
		related: {
			expansions: mapIgdbRelated(payload.expansions),
			dlcs: mapIgdbRelated(payload.dlcs),
			standalone: mapIgdbRelated(payload.standalone_expansions),
			remakes: mapIgdbRelated(payload.remakes),
			remasters: mapIgdbRelated(payload.remasters),
		},
	};
}

const extrasMemory = new BoundedTtlCache<GameDetailExtras>(
	EXTRAS_TTL_SEC * 1000,
	500,
);

/** Cached a day — these change about as often as a game gets a new award. */
export async function fetchGameDetailExtras(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
}): Promise<GameDetailExtras | null> {
	const key = `${input.igdbId}:${input.steamAppId ?? ""}`;
	const withVerdict = async (
		extras: GameDetailExtras,
	): Promise<GameDetailExtras> =>
		input.steamAppId == null
			? extras
			: {
					...extras,
					critics: {
						...extras.critics,
						steam: await fetchSteamReviewVerdict(input.steamAppId),
					},
				};
	const hit = extrasMemory.get(key);
	if (hit) return withVerdict(hit);
	try {
		const extras = await cachedRead(
			await cacheRedis(),
			`sense:game-extras:v3:${key}`,
			EXTRAS_TTL_SEC,
			() => loadGameDetailExtras(input),
		);
		extrasMemory.set(key, extras);
		return withVerdict(extras);
	} catch (error) {
		console.error(`[games] extras for ${input.igdbId}`, error);
		return null;
	}
}
