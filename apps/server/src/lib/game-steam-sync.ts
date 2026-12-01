import type {
	SteamOwnedGame,
	SteamReadResult,
	SteamWishlistItem,
} from "./game-steam-web-api";

/** Steam app ids looked up on IGDB per sync — the rest match on the next sync. */
export const STEAM_SYNC_MAX_NEW_LOOKUPS = 150;

export type SteamReadState =
	| "ok"
	| "private"
	| "not_configured"
	| "unavailable";

/** Stored on `patron_steam_connection.last_sync_summary` and shown in Settings. */
export type SteamSyncSummary = {
	wishlist: SteamReadState;
	/** Games on the Steam wishlist (all, matched or not). */
	wishlistTotal: number;
	/** New rows added to the Sense wishlist by this sync. */
	wishlistAdded: number;
	/** Steam wishlist games not yet found in the catalogue. */
	wishlistUnmatched: number;
	library: SteamReadState;
	/** Owned Steam games stored with playtime. */
	libraryCount: number;
};

export type SteamWishlistImportPlan = {
	/** Sense wishlist rows to insert (deduped by game). */
	toInsert: { gameId: number; addedAt: Date }[];
	/** Matched app ids to remember so they are never re-added after removal. */
	newlySeenAppIds: number[];
	unmatchedCount: number;
};

/**
 * Decide which Steam wishlist games enter the Sense wishlist.
 * - An app already seen by an earlier sync is skipped, so removing it on Sense sticks.
 * - An unmatched app is not marked seen, so it can match on a later sync.
 * - A game the patron already logged or saved is marked seen but not inserted.
 */
export function planSteamWishlistImport(input: {
	wishlist: readonly SteamWishlistItem[];
	appToGame: ReadonlyMap<number, number>;
	seenAppIds: ReadonlySet<number>;
	loggedGameIds: ReadonlySet<number>;
	wishlistedGameIds: ReadonlySet<number>;
	now: Date;
}): SteamWishlistImportPlan {
	const toInsert: SteamWishlistImportPlan["toInsert"] = [];
	const newlySeenAppIds: number[] = [];
	const plannedGames = new Set<number>();
	let unmatchedCount = 0;

	for (const item of input.wishlist) {
		if (input.seenAppIds.has(item.appId)) continue;
		const gameId = input.appToGame.get(item.appId);
		if (gameId == null) {
			unmatchedCount += 1;
			continue;
		}
		newlySeenAppIds.push(item.appId);
		if (
			plannedGames.has(gameId) ||
			input.loggedGameIds.has(gameId) ||
			input.wishlistedGameIds.has(gameId)
		) {
			continue;
		}
		plannedGames.add(gameId);
		toInsert.push({ gameId, addedAt: item.addedAt ?? input.now });
	}

	return { toInsert, newlySeenAppIds, unmatchedCount };
}

/** App ids that still need a catalogue lookup — newest wishlist adds first, capped. */
export function steamAppIdsToResolve(input: {
	wishlist: readonly SteamWishlistItem[];
	seenAppIds: ReadonlySet<number>;
	limit?: number;
}): number[] {
	const limit = input.limit ?? STEAM_SYNC_MAX_NEW_LOOKUPS;
	const pending = input.wishlist
		.filter((item) => !input.seenAppIds.has(item.appId))
		.sort((a, b) => (b.addedAt?.getTime() ?? 0) - (a.addedAt?.getTime() ?? 0));
	return [...new Set(pending.map((item) => item.appId))].slice(0, limit);
}

export function buildSteamSyncSummary(input: {
	wishlist: SteamReadResult<SteamWishlistItem>;
	library: SteamReadResult<SteamOwnedGame>;
	plan: SteamWishlistImportPlan | null;
	insertedCount: number;
}): SteamSyncSummary {
	return {
		wishlist: input.wishlist.kind,
		wishlistTotal:
			input.wishlist.kind === "ok" ? input.wishlist.items.length : 0,
		wishlistAdded: input.insertedCount,
		wishlistUnmatched: input.plan?.unmatchedCount ?? 0,
		library: input.library.kind,
		libraryCount: input.library.kind === "ok" ? input.library.items.length : 0,
	};
}

const READ_STATES: readonly SteamReadState[] = [
	"ok",
	"private",
	"not_configured",
	"unavailable",
];

/** Defensive read of the stored JSON (older or hand-edited rows). */
export function readSteamSyncSummary(raw: unknown): SteamSyncSummary | null {
	if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const state = (value: unknown): SteamReadState =>
		READ_STATES.includes(value as SteamReadState)
			? (value as SteamReadState)
			: "unavailable";
	const count = (value: unknown): number =>
		typeof value === "number" && Number.isFinite(value) && value >= 0
			? Math.floor(value)
			: 0;
	return {
		wishlist: state(record.wishlist),
		wishlistTotal: count(record.wishlistTotal),
		wishlistAdded: count(record.wishlistAdded),
		wishlistUnmatched: count(record.wishlistUnmatched),
		library: state(record.library),
		libraryCount: count(record.libraryCount),
	};
}
