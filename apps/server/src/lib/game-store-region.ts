import { readCatalogWatchRegionPrefOrNull } from "./watchlist-streaming-alerts";

/**
 * Country game store prices are shown for (Steam price, IsThereAnyDeal shops).
 * Separate from the streaming catalogue watch region: where a patron buys games
 * is not where they subscribe to streaming. Must match web `PROFILE_PREF_GAME_STORE_REGION`.
 */
export const PROFILE_PREF_GAME_STORE_REGION = "gameStoreRegion" as const;

/** Two-letter ISO code the patron picked for game stores, or `null` when unset/invalid. */
export function readExplicitGameStoreRegionPref(
	preferences: Record<string, unknown> | null | undefined,
): string | null {
	const raw = preferences?.[PROFILE_PREF_GAME_STORE_REGION];
	if (typeof raw !== "string") return null;
	const region = raw.trim().toUpperCase();
	return /^[A-Z]{2}$/.test(region) ? region : null;
}

/**
 * Region for game prices. The game store region wins; until the patron sets
 * one, their watch region is the starting guess (usually the same country).
 * `null` means neither is set, so the page asks for a store region.
 */
export function readGameStoreRegionPref(
	preferences: Record<string, unknown> | null | undefined,
): string | null {
	return (
		readExplicitGameStoreRegionPref(preferences) ??
		readCatalogWatchRegionPrefOrNull(preferences)
	);
}
