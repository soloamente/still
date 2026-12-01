/**
 * Steam Web API reads for a connected patron (wishlist + owned games).
 * Both depend on the patron's Steam privacy settings, so a reply without data
 * is reported as `private` rather than as an empty library.
 */

const STEAM_API_ORIGIN = "https://api.steampowered.com";
const STEAM_FETCH_TIMEOUT_MS = 15_000;

export type SteamWishlistItem = { appId: number; addedAt: Date | null };

export type SteamOwnedGame = {
	appId: number;
	playtimeMinutes: number;
	lastPlayedAt: Date | null;
};

export type SteamReadResult<T> =
	| { kind: "ok"; items: T[] }
	/** Steam answered but hid the data (private profile / game details). */
	| { kind: "private" }
	/** No `STEAM_WEB_API_KEY` on the server — this read needs one. */
	| { kind: "not_configured" }
	/** Network failure, bad key, or a reply we cannot read. */
	| { kind: "unavailable" };

function positiveInt(value: unknown): number | null {
	return typeof value === "number" && Number.isInteger(value) && value > 0
		? value
		: null;
}

function unixDate(value: unknown): Date | null {
	const seconds = positiveInt(value);
	return seconds == null ? null : new Date(seconds * 1000);
}

function steamResponseRecord(json: unknown): Record<string, unknown> | null {
	if (json == null || typeof json !== "object" || Array.isArray(json)) {
		return null;
	}
	const response = (json as Record<string, unknown>).response;
	if (response == null || typeof response !== "object") return null;
	return response as Record<string, unknown>;
}

/**
 * `IWishlistService/GetWishlist` — `{ response: { items: [...] } }`.
 * Steam returns `{ response: {} }` both for a private wishlist and an empty one,
 * so that shape is `private`; the UI words it as "nothing public".
 */
export function parseSteamWishlistResponse(
	json: unknown,
): SteamReadResult<SteamWishlistItem> {
	const response = steamResponseRecord(json);
	if (!response) return { kind: "unavailable" };
	if (!Array.isArray(response.items)) return { kind: "private" };
	const items: SteamWishlistItem[] = [];
	for (const raw of response.items) {
		if (raw == null || typeof raw !== "object") continue;
		const entry = raw as Record<string, unknown>;
		const appId = positiveInt(entry.appid);
		if (appId == null) continue;
		items.push({ appId, addedAt: unixDate(entry.date_added) });
	}
	return { kind: "ok", items };
}

/**
 * `IPlayerService/GetOwnedGames` — `{ response: { game_count, games } }`.
 * A private profile answers `{ response: {} }` (no `game_count`).
 */
export function parseSteamOwnedGamesResponse(
	json: unknown,
): SteamReadResult<SteamOwnedGame> {
	const response = steamResponseRecord(json);
	if (!response) return { kind: "unavailable" };
	if (typeof response.game_count !== "number") return { kind: "private" };
	const games = Array.isArray(response.games) ? response.games : [];
	const items: SteamOwnedGame[] = [];
	for (const raw of games) {
		if (raw == null || typeof raw !== "object") continue;
		const entry = raw as Record<string, unknown>;
		const appId = positiveInt(entry.appid);
		if (appId == null) continue;
		const minutes =
			typeof entry.playtime_forever === "number" && entry.playtime_forever > 0
				? Math.round(entry.playtime_forever)
				: 0;
		items.push({
			appId,
			playtimeMinutes: minutes,
			lastPlayedAt: unixDate(entry.rtime_last_played),
		});
	}
	return { kind: "ok", items };
}

function steamWebApiKey(): string | null {
	return process.env.STEAM_WEB_API_KEY?.trim() || null;
}

async function getSteamJson(url: URL): Promise<unknown | null> {
	try {
		const res = await fetch(url, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(STEAM_FETCH_TIMEOUT_MS),
		});
		if (!res.ok) {
			console.error(`[steam] ${url.pathname} HTTP ${res.status}`);
			return null;
		}
		return await res.json();
	} catch (error) {
		console.error(`[steam] ${url.pathname} request failed`, error);
		return null;
	}
}

/** Wishlist works without a key; the key is sent when configured. */
export async function fetchSteamWishlist(
	steamId: string,
): Promise<SteamReadResult<SteamWishlistItem>> {
	const url = new URL(`${STEAM_API_ORIGIN}/IWishlistService/GetWishlist/v1/`);
	url.searchParams.set("steamid", steamId);
	const key = steamWebApiKey();
	if (key) url.searchParams.set("key", key);
	const json = await getSteamJson(url);
	return json == null
		? { kind: "unavailable" }
		: parseSteamWishlistResponse(json);
}

/** Owned games need `STEAM_WEB_API_KEY` (server env only). */
export async function fetchSteamOwnedGames(
	steamId: string,
): Promise<SteamReadResult<SteamOwnedGame>> {
	const key = steamWebApiKey();
	if (!key) return { kind: "not_configured" };
	const url = new URL(`${STEAM_API_ORIGIN}/IPlayerService/GetOwnedGames/v1/`);
	url.searchParams.set("steamid", steamId);
	url.searchParams.set("key", key);
	url.searchParams.set("include_played_free_games", "1");
	const json = await getSteamJson(url);
	return json == null
		? { kind: "unavailable" }
		: parseSteamOwnedGamesResponse(json);
}
