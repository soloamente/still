/** Steam store price rows expire after one hour — aligned with `games` route refresh. */
export const GAME_PRICE_SYNC_MAX_AGE_MS = 60 * 60 * 1000;

export const GAME_CATALOGUE_DEFAULT_LIMIT = 24;
export const GAME_CATALOGUE_MAX_LIMIT = 60;

export type StoredGamePricePayload = {
	region?: string;
	price?: {
		currency: string;
		initialCents: number;
		finalCents: number;
		discountPercent: number;
	};
	requirements?: { minimum?: string; recommended?: string } | null;
	/** Windows / macOS / Linux requirements (rows cached before this only have `requirements`). */
	requirementsByPlatform?: Partial<
		Record<
			"windows" | "mac" | "linux",
			{ minimum?: string; recommended?: string }
		>
	>;
	dlc?: string[];
	achievements?: {
		name: string;
		description: string;
		icon: string;
	}[];
	steamMovies?: unknown;
};

export function normalizeWatchRegion(
	region: string | null | undefined,
): string | null {
	if (region == null) return null;
	const trimmed = region.trim();
	return trimmed ? trimmed.toLowerCase() : null;
}

/** Region code stored alongside cached Steam commerce fields in `price_payload`. */
export function readCachedGamePriceRegion(payload: unknown): string | null {
	if (!payload || typeof payload !== "object") return null;
	const region = (payload as { region?: unknown }).region;
	return typeof region === "string" ? normalizeWatchRegion(region) : null;
}

export function parseGameCatalogueLimit(raw: number | undefined): number {
	if (raw == null || !Number.isFinite(raw)) return GAME_CATALOGUE_DEFAULT_LIMIT;
	return Math.min(GAME_CATALOGUE_MAX_LIMIT, Math.max(1, Math.floor(raw)));
}

/** Next catalogue or search window. Capped so a bad offset cannot walk IGDB forever. */
export function parseGameCatalogueOffset(raw: number | undefined): number {
	if (raw == null || !Number.isFinite(raw) || raw < 0) return 0;
	return Math.min(5_000, Math.floor(raw));
}

export function shouldRefreshGameSteamPrice(input: {
	steamAppId: number | null;
	watchRegion: string | null;
	cachedRegion: string | null;
	priceSyncedAt: Date | null;
	now?: Date;
}): boolean {
	if (input.steamAppId == null) return false;
	if (normalizeWatchRegion(input.watchRegion) == null) return false;
	const patronRegion = normalizeWatchRegion(input.watchRegion);
	if (!input.cachedRegion) return true;
	if (input.cachedRegion.toLowerCase() !== patronRegion) return true;
	if (!input.priceSyncedAt) return true;
	const now = input.now ?? new Date();
	return (
		now.getTime() - input.priceSyncedAt.getTime() > GAME_PRICE_SYNC_MAX_AGE_MS
	);
}

/**
 * Drop the region-priced part only. Requirements, DLC and trailers are the
 * same in every region, so a patron in another region still sees them.
 */
function withoutSteamCommerce<T extends StoredGamePricePayload>(payload: T): T {
	return { ...payload, price: undefined };
}

/** Patrons without a watch region must not see another region's cached Steam price. */
export function pricePayloadForWatchRegion<T extends StoredGamePricePayload>(
	payload: T,
	watchRegion: string | null,
): T {
	const patronRegion = normalizeWatchRegion(watchRegion);
	if (patronRegion == null) return withoutSteamCommerce(payload);
	const cachedRegion = readCachedGamePriceRegion(payload);
	if (cachedRegion && cachedRegion !== patronRegion) {
		return withoutSteamCommerce(payload);
	}
	return payload;
}

/**
 * When a Steam refresh was attempted but failed, omit commerce fields instead of 500ing.
 * Otherwise keep the region-scoped cache.
 */
export function resolveGamePricePayloadAfterRefresh<
	T extends StoredGamePricePayload,
>(
	cached: T,
	watchRegion: string | null,
	refreshed: T | null,
	attemptedRefresh: boolean,
): T {
	if (refreshed) return refreshed;
	const scoped = pricePayloadForWatchRegion(cached, watchRegion);
	if (attemptedRefresh) return withoutSteamCommerce(scoped);
	return scoped;
}
