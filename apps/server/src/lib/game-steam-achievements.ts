import { BoundedTtlCache } from "./bounded-ttl-cache";
import { cachedRead, cacheRedis } from "./redis-cache";

/**
 * Steam achievements for a game page: the game's achievement list with global
 * unlock rates (shared, cached a day) and one patron's unlocks (cached briefly).
 */

const STEAM_API_ORIGIN = "https://api.steampowered.com";
const STEAM_FETCH_TIMEOUT_MS = 12_000;
const DEFINITIONS_TTL_SEC = 24 * 60 * 60;
const PLAYER_TTL_SEC = 10 * 60;

export type SteamAchievementDefinition = {
	apiName: string;
	name: string;
	/** Steam omits it for hidden achievements. */
	description: string | null;
	iconUrl: string | null;
	iconGrayUrl: string | null;
	hidden: boolean;
	/** Share of all Steam players who unlocked it, 0–100. */
	globalPercent: number | null;
};

export type SteamPlayerAchievementsResult =
	| { kind: "ok"; unlocked: Record<string, number> }
	/** 403 — private profile, or (Steam answers the same) a game they don't own. */
	| { kind: "forbidden" }
	/** 400 "no stats" — the account has no stats for this app. */
	| { kind: "no_stats" }
	| { kind: "unavailable" };

function steamWebApiKey(): string | null {
	return process.env.STEAM_WEB_API_KEY?.trim() || null;
}

function httpsOrNull(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	// Steam still returns some http CDN links — upgrade them for the page.
	return trimmed.replace(/^http:\/\//, "https://");
}

/** `GetSchemaForGame` → achievement list (no rates yet). */
export function parseSteamAchievementSchema(
	json: unknown,
): Omit<SteamAchievementDefinition, "globalPercent">[] {
	const list = (
		json as {
			game?: { availableGameStats?: { achievements?: unknown } };
		} | null
	)?.game?.availableGameStats?.achievements;
	if (!Array.isArray(list)) return [];
	const out: Omit<SteamAchievementDefinition, "globalPercent">[] = [];
	for (const raw of list) {
		if (raw == null || typeof raw !== "object") continue;
		const entry = raw as Record<string, unknown>;
		const apiName = typeof entry.name === "string" ? entry.name : "";
		if (!apiName) continue;
		const name =
			typeof entry.displayName === "string" && entry.displayName.trim()
				? entry.displayName.trim()
				: apiName;
		const description =
			typeof entry.description === "string" && entry.description.trim()
				? entry.description.trim()
				: null;
		out.push({
			apiName,
			name,
			description,
			iconUrl: httpsOrNull(entry.icon),
			iconGrayUrl: httpsOrNull(entry.icongray),
			hidden: entry.hidden === 1 || entry.hidden === true,
		});
	}
	return out;
}

/** `GetGlobalAchievementPercentagesForApp` → api name → percent (Steam sends strings). */
export function parseSteamGlobalPercentages(
	json: unknown,
): Map<string, number> {
	const list = (
		json as { achievementpercentages?: { achievements?: unknown } } | null
	)?.achievementpercentages?.achievements;
	const map = new Map<string, number>();
	if (!Array.isArray(list)) return map;
	for (const raw of list) {
		if (raw == null || typeof raw !== "object") continue;
		const entry = raw as Record<string, unknown>;
		if (typeof entry.name !== "string") continue;
		const percent =
			typeof entry.percent === "number"
				? entry.percent
				: Number.parseFloat(String(entry.percent));
		if (Number.isFinite(percent)) {
			map.set(entry.name, Math.min(100, Math.max(0, percent)));
		}
	}
	return map;
}

/** `GetPlayerAchievements` body → unlocked api names with unix unlock time. */
export function parseSteamPlayerAchievements(
	status: number,
	json: unknown,
): SteamPlayerAchievementsResult {
	const stats = (json as { playerstats?: Record<string, unknown> } | null)
		?.playerstats;
	if (status === 403) return { kind: "forbidden" };
	if (status === 400) {
		return typeof stats?.error === "string" && /no stats/i.test(stats.error)
			? { kind: "no_stats" }
			: { kind: "unavailable" };
	}
	if (status !== 200 || !stats || stats.success !== true) {
		return { kind: "unavailable" };
	}
	const unlocked: Record<string, number> = {};
	const list = Array.isArray(stats.achievements) ? stats.achievements : [];
	for (const raw of list) {
		if (raw == null || typeof raw !== "object") continue;
		const entry = raw as Record<string, unknown>;
		if (typeof entry.apiname !== "string" || entry.achieved !== 1) continue;
		unlocked[entry.apiname] =
			typeof entry.unlocktime === "number" ? entry.unlocktime : 0;
	}
	return { kind: "ok", unlocked };
}

async function steamGet(
	url: URL,
): Promise<{ status: number; json: unknown } | null> {
	try {
		const res = await fetch(url, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(STEAM_FETCH_TIMEOUT_MS),
		});
		const json = await res.json().catch(() => null);
		return { status: res.status, json };
	} catch (error) {
		console.error(`[steam] ${url.pathname} request failed`, error);
		return null;
	}
}

const definitionsMemory = new BoundedTtlCache<SteamAchievementDefinition[]>(
	DEFINITIONS_TTL_SEC * 1000,
	300,
);

async function loadDefinitionsFromSteam(
	appId: number,
	key: string,
): Promise<SteamAchievementDefinition[]> {
	const schemaUrl = new URL(
		`${STEAM_API_ORIGIN}/ISteamUserStats/GetSchemaForGame/v2/`,
	);
	schemaUrl.searchParams.set("key", key);
	schemaUrl.searchParams.set("appid", String(appId));
	schemaUrl.searchParams.set("l", "english");
	const ratesUrl = new URL(
		`${STEAM_API_ORIGIN}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/`,
	);
	ratesUrl.searchParams.set("gameid", String(appId));
	const [schema, rates] = await Promise.all([
		steamGet(schemaUrl),
		steamGet(ratesUrl),
	]);
	if (!schema || schema.status !== 200) {
		// Throw so a Steam outage is not cached as "this game has none".
		throw new Error(`Steam achievement schema HTTP ${schema?.status ?? 0}`);
	}
	const percents = parseSteamGlobalPercentages(rates?.json ?? null);
	return parseSteamAchievementSchema(schema.json).map((entry) => ({
		...entry,
		globalPercent: percents.get(entry.apiName) ?? null,
	}));
}

/**
 * The game's achievements with global rates. `null` when the server has no
 * Steam key or Steam could not be reached; `[]` when the game has none.
 */
export async function fetchSteamAchievementDefinitions(
	appId: number,
): Promise<SteamAchievementDefinition[] | null> {
	const key = steamWebApiKey();
	if (!key) return null;
	const memoryKey = String(appId);
	const hit = definitionsMemory.get(memoryKey);
	if (hit) return hit;
	try {
		const list = await cachedRead(
			await cacheRedis(),
			`sense:steam-achievements:v1:${appId}`,
			DEFINITIONS_TTL_SEC,
			() => loadDefinitionsFromSteam(appId, key),
		);
		definitionsMemory.set(memoryKey, list);
		return list;
	} catch (error) {
		console.error(`[steam] achievements for app ${appId}`, error);
		return null;
	}
}

const playerMemory = new BoundedTtlCache<SteamPlayerAchievementsResult>(
	PLAYER_TTL_SEC * 1000,
	2000,
);

/** One patron's unlocks for one app (needs public game details on Steam). */
export async function fetchSteamPlayerAchievements(
	steamId: string,
	appId: number,
): Promise<SteamPlayerAchievementsResult> {
	const key = steamWebApiKey();
	if (!key) return { kind: "unavailable" };
	const memoryKey = `${steamId}:${appId}`;
	const hit = playerMemory.get(memoryKey);
	if (hit) return hit;
	const url = new URL(
		`${STEAM_API_ORIGIN}/ISteamUserStats/GetPlayerAchievements/v1/`,
	);
	url.searchParams.set("key", key);
	url.searchParams.set("steamid", steamId);
	url.searchParams.set("appid", String(appId));
	const res = await steamGet(url);
	const result: SteamPlayerAchievementsResult = res
		? parseSteamPlayerAchievements(res.status, res.json)
		: { kind: "unavailable" };
	// Do not hold on to a transient failure.
	if (result.kind !== "unavailable") playerMemory.set(memoryKey, result);
	return result;
}

export type GameAchievementViewerState =
	| "ok"
	| "signed_out"
	| "not_connected"
	| "not_owned"
	| "private"
	| "unavailable";

export type GameAchievementItem = SteamAchievementDefinition & {
	/** ISO time, or null while locked. */
	unlockedAt: string | null;
};

export type GameAchievementsPayload = {
	available: boolean;
	total: number;
	items: GameAchievementItem[];
	viewer: { state: GameAchievementViewerState; unlockedCount: number };
};

/**
 * Merge the list with one viewer's unlocks. Hidden achievements keep their
 * description back until the viewer has unlocked them. Most common first.
 */
export function buildGameAchievementsPayload(input: {
	definitions: readonly SteamAchievementDefinition[] | null;
	viewerState: GameAchievementViewerState;
	unlocked: Record<string, number> | null;
}): GameAchievementsPayload {
	const definitions = input.definitions ?? [];
	const unlocked = input.unlocked ?? {};
	const items: GameAchievementItem[] = definitions
		.map((entry) => {
			const unlockTime = unlocked[entry.apiName];
			const isUnlocked = unlockTime !== undefined;
			return {
				...entry,
				description: entry.hidden && !isUnlocked ? null : entry.description,
				unlockedAt: isUnlocked
					? new Date(Math.max(0, unlockTime) * 1000).toISOString()
					: null,
			};
		})
		.sort((a, b) => (b.globalPercent ?? -1) - (a.globalPercent ?? -1));
	return {
		available: definitions.length > 0,
		total: definitions.length,
		items,
		viewer: {
			state: input.viewerState,
			unlockedCount: items.filter((item) => item.unlockedAt != null).length,
		},
	};
}
