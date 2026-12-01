import { env } from "@still/env/server";

import { cacheRedis } from "./redis-cache";

/**
 * Where to buy for a game.
 * IsThereAnyDeal lists each shop, the price for a country, an optional voucher
 * code, and an itad.link URL. Those prices and links are shown as returned.
 * A Steam app id is looked up on their Steam shop. With no Steam id, the title
 * must match their lookup exactly. A miss keeps the first-party store names.
 *
 * Their API allows 1000 requests in a 5 minute window. A game id is kept for
 * 7 days (a miss for 12 hours) and shop prices for 1 hour, in memory and Redis.
 * A failed call does not replace a stored result.
 */

export type GamePlatformLogo = {
	name: string;
	logoUrl: string;
};

export type GameStoreOffer = {
	id: string;
	storeName: string;
	logoUrl: string | null;
	priceText: string | null;
	savingsPercent: number | null;
	href: string | null;
	/** Shop voucher code, when IsThereAnyDeal included one. The price is already theirs. */
	couponCode?: string | null;
	/** All-time low from GG.deals, formatted. Absent on shop rows. */
	historicalPriceText?: string | null;
	source?: "itad" | "ggdeals";
};

/** Shop 61 is Steam in the IsThereAnyDeal prices sample. */
const ITAD_STEAM_SHOP_ID = 61;
const ITAD_API = "https://api.isthereanydeal.com";
/** Shop prices move during a sale; this matches the Steam price refresh. */
const PRICE_TTL_SEC = 60 * 60;
/** An ITAD game id does not change when a shop price does. */
const ID_HIT_TTL_SEC = 7 * 24 * 60 * 60;
/** A title they do not list yet. Long enough that browsing does not retry. */
const ID_MISS_TTL_SEC = 12 * 60 * 60;

type ItadMoney = {
	amount?: number;
	currency?: string;
};

export type ItadShopDeal = {
	shop?: { id?: number; name?: string };
	price?: ItadMoney;
	cut?: number;
	voucher?: unknown;
	url?: string;
};

type MemoryEntry<T> = {
	at: number;
	value: T;
};

type ItadCall<T> = { ok: true; data: T } | { ok: false };

type IdLookup =
	| { status: "hit"; id: string }
	| { status: "miss" }
	| { status: "error" };

const idMemory = new Map<string, MemoryEntry<string | null>>();
const priceMemory = new Map<string, MemoryEntry<GameStoreOffer[]>>();
const priceInflight = new Map<string, Promise<GameStoreOffer[]>>();

export function igdbPlatformLogoUrl(imageId: string): string {
	return `https://images.igdb.com/igdb/image/upload/t_logo_med/${imageId}.png`;
}

export function platformLogosFromIgdb(
	platforms:
		| readonly {
				name?: string | null;
				platform_logo?: { image_id?: string | null } | null;
		  }[]
		| undefined,
): GamePlatformLogo[] {
	const logos: GamePlatformLogo[] = [];
	const seen = new Set<string>();
	for (const platform of platforms ?? []) {
		const imageId = platform.platform_logo?.image_id?.trim();
		const name = platform.name?.trim();
		if (!imageId || !name || seen.has(imageId)) continue;
		seen.add(imageId);
		logos.push({ name, logoUrl: igdbPlatformLogoUrl(imageId) });
	}
	return logos;
}

/** Keep the affiliate link only when it is an IsThereAnyDeal redirect. */
export function itadListingUrl(url: string | undefined): string | null {
	if (!url) return null;
	try {
		const parsed = new URL(url);
		if (parsed.origin !== "https://itad.link") return null;
		if (parsed.pathname.length <= 1) return null;
		return url;
	} catch {
		return null;
	}
}

/** IsThereAnyDeal prices v3 sends the voucher as a bare string ("ITAD15"); an object `{ code }` is kept for safety. */
export function readItadVoucherCode(voucher: unknown): string | null {
	if (typeof voucher === "string") return voucher.trim() || null;
	if (!voucher || typeof voucher !== "object") return null;
	const code = (voucher as { code?: unknown }).code;
	return typeof code === "string" && code.trim() ? code.trim() : null;
}

function formatItadMoney(money: ItadMoney | undefined): string | null {
	const amount = money?.amount;
	const currency = money?.currency;
	if (amount == null || !Number.isFinite(amount) || !currency) return null;
	try {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency,
		}).format(amount);
	} catch {
		return null;
	}
}

/** One row per shop, cheapest first. Prices, cuts, and links stay as sent. */
export function mapItadDeals(deals: readonly ItadShopDeal[]): GameStoreOffer[] {
	const byShop = new Map<number, { amount: number; offer: GameStoreOffer }>();
	for (const deal of deals) {
		const shopId = deal.shop?.id;
		const storeName = deal.shop?.name?.trim();
		const amount = deal.price?.amount;
		const priceText = formatItadMoney(deal.price);
		if (shopId == null || !storeName || amount == null || !priceText) continue;
		const cut = deal.cut;
		const offer: GameStoreOffer = {
			id: String(shopId),
			storeName,
			logoUrl: null,
			priceText,
			savingsPercent:
				typeof cut === "number" && cut > 0 ? Math.round(cut) : null,
			href: itadListingUrl(deal.url),
			couponCode: readItadVoucherCode(deal.voucher),
			source: "itad",
		};
		const existing = byShop.get(shopId);
		if (!existing || amount < existing.amount) {
			byShop.set(shopId, { amount, offer });
		}
	}
	return [...byShop.values()]
		.sort((left, right) => left.amount - right.amount)
		.map((row) => row.offer);
}

function logoForStoreName(
	storeName: string,
	logos: readonly GamePlatformLogo[],
): string | null {
	const lower = storeName.toLowerCase();
	const family = lower.includes("playstation")
		? "playstation"
		: lower.includes("xbox")
			? "xbox"
			: lower.includes("nintendo")
				? "nintendo"
				: lower.includes("steam")
					? "pc"
					: null;
	if (!family) return null;
	const match = logos.find((logo) => {
		const name = logo.name.toLowerCase();
		if (family === "pc") {
			return (
				name === "pc" ||
				name.startsWith("pc ") ||
				name.includes("microsoft windows")
			);
		}
		return name.includes(family);
	});
	return match?.logoUrl ?? null;
}

/** First-party names when IsThereAnyDeal has no row. "PC" is a platform, not a store. */
export function fallbackStoreOffers(input: {
	storeNames: readonly string[];
	platformLogos: readonly GamePlatformLogo[];
}): GameStoreOffer[] {
	return input.storeNames
		.filter((name) => name !== "PC")
		.map((storeName) => ({
			id: storeName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
			storeName,
			logoUrl: logoForStoreName(storeName, input.platformLogos),
			priceText: null,
			savingsPercent: null,
			href: null,
		}));
}

/**
 * Feed rows lead and keep the price IsThereAnyDeal sent.
 * First-party stores they did not list stay on the rail with no invented amount.
 * A regional Steam price is added only when the feed has no Steam row.
 */
export function resolveGameStoreOffers(input: {
	deals: readonly GameStoreOffer[];
	storeNames: readonly string[];
	platformLogos: readonly GamePlatformLogo[];
	steamPriceText: string | null;
	steamDiscountPercent: number | null;
}): GameStoreOffer[] {
	const fallback = fallbackStoreOffers({
		storeNames: input.storeNames,
		platformLogos: input.platformLogos,
	});
	const seen = new Set(input.deals.map((deal) => deal.storeName.toLowerCase()));
	const combined = [
		...input.deals,
		...fallback.filter((offer) => !seen.has(offer.storeName.toLowerCase())),
	];
	const feedHasSteamPrice = combined.some(
		(offer) =>
			offer.storeName.toLowerCase() === "steam" && offer.priceText != null,
	);
	if (!input.steamPriceText || feedHasSteamPrice) return combined;

	const discount =
		input.steamDiscountPercent != null && input.steamDiscountPercent > 0
			? input.steamDiscountPercent
			: null;
	return [
		{
			id: "steam",
			storeName: "Steam",
			logoUrl: logoForStoreName("Steam", input.platformLogos),
			priceText: input.steamPriceText,
			savingsPercent: discount,
			href: null,
			couponCode: null,
		},
		...combined,
	];
}

function itadApiKey(): string | null {
	const key = env.ITAD_API_KEY?.trim();
	return key ? key : null;
}

function itadCountry(country: string | null): string {
	if (country && /^[A-Za-z]{2}$/.test(country)) return country.toUpperCase();
	return "US";
}

function freshMemory<T>(
	map: Map<string, MemoryEntry<T>>,
	key: string,
	ttlSec: number,
): T | undefined {
	const entry = map.get(key);
	if (!entry) return undefined;
	if (Date.now() - entry.at >= ttlSec * 1000) return undefined;
	return entry.value;
}

function remember<T>(
	map: Map<string, MemoryEntry<T>>,
	key: string,
	value: T,
): void {
	map.set(key, { at: Date.now(), value });
}

function priceCacheKey(input: {
	title: string;
	steamAppId: number | null;
	country: string;
}): string {
	if (input.steamAppId != null) {
		// v3: v2 rows were cached with every voucher dropped (string vouchers were misread).
		return `sense:itad:prices:v3:steam:${input.steamAppId}:${input.country}`;
	}
	return `sense:itad:prices:v3:title:${encodeURIComponent(input.title.trim())}:${input.country}`;
}

function idCacheKey(input: {
	title: string;
	steamAppId: number | null;
}): string {
	if (input.steamAppId != null) {
		return `sense:itad:id:v1:steam:${input.steamAppId}`;
	}
	return `sense:itad:id:v1:title:${encodeURIComponent(input.title.trim())}`;
}

async function itadJson<T>(path: string, body: unknown): Promise<ItadCall<T>> {
	const key = itadApiKey();
	if (!key) return { ok: false };
	const route = path.split("?")[0] ?? path;
	try {
		const res = await fetch(`${ITAD_API}${path}`, {
			method: "POST",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/json",
				"User-Agent": "Sense/1.0",
				"ITAD-API-Key": key,
			},
			body: JSON.stringify(body),
		});
		if (res.status === 429) {
			console.error(
				`[itad] rate limited ${route} retry-after=${res.headers.get("retry-after") ?? "unknown"}`,
			);
			return { ok: false };
		}
		if (!res.ok) {
			console.error(`[itad] ${route} ${res.status}`);
			return { ok: false };
		}
		return { ok: true, data: (await res.json()) as T };
	} catch (error) {
		console.error(`[itad] ${route} failed`, error);
		return { ok: false };
	}
}

async function readRedis<T>(key: string): Promise<T | undefined> {
	const redis = await cacheRedis();
	if (!redis) return undefined;
	try {
		const cached = await redis.get<T>(key);
		if (cached === null || cached === undefined) return undefined;
		return cached;
	} catch {
		return undefined;
	}
}

async function writeRedis(
	key: string,
	value: unknown,
	ttlSec: number,
): Promise<void> {
	const redis = await cacheRedis();
	if (!redis) return;
	try {
		await redis.set(key, value, { ex: ttlSec });
	} catch {
		// A cache write must not turn into another IsThereAnyDeal call.
	}
}

function freshId(key: string): string | null | undefined {
	const entry = idMemory.get(key);
	if (!entry) return undefined;
	const ttlSec = entry.value ? ID_HIT_TTL_SEC : ID_MISS_TTL_SEC;
	if (Date.now() - entry.at >= ttlSec * 1000) return undefined;
	return entry.value;
}

async function lookupItadGameId(input: {
	title: string;
	steamAppId: number | null;
}): Promise<IdLookup> {
	const key = idCacheKey(input);
	const memoryId = freshId(key);
	if (memoryId !== undefined) {
		return memoryId ? { status: "hit", id: memoryId } : { status: "miss" };
	}
	const stored = await readRedis<{ id: string | null }>(key);
	if (stored && "id" in stored) {
		remember(idMemory, key, stored.id);
		return stored.id ? { status: "hit", id: stored.id } : { status: "miss" };
	}

	const shopKey =
		input.steamAppId != null ? `app/${input.steamAppId}` : input.title.trim();
	if (!shopKey) return { status: "miss" };
	const call =
		input.steamAppId != null
			? await itadJson<Record<string, string | null>>(
					`/lookup/id/shop/${ITAD_STEAM_SHOP_ID}/v1`,
					[shopKey],
				)
			: await itadJson<Record<string, string | null>>("/lookup/id/title/v1", [
					shopKey,
				]);
	if (!call.ok) return { status: "error" };
	const id = call.data[shopKey];
	const resolved = typeof id === "string" && id ? id : null;
	remember(idMemory, key, resolved);
	await writeRedis(
		key,
		{ id: resolved },
		resolved ? ID_HIT_TTL_SEC : ID_MISS_TTL_SEC,
	);
	return resolved ? { status: "hit", id: resolved } : { status: "miss" };
}

async function loadItadGameOffersUncached(input: {
	title: string;
	steamAppId: number | null;
	country: string | null;
}): Promise<GameStoreOffer[]> {
	const country = itadCountry(input.country);
	const key = priceCacheKey({ ...input, country });
	const memory = freshMemory(priceMemory, key, PRICE_TTL_SEC);
	if (memory) return memory;
	const stored = await readRedis<GameStoreOffer[]>(key);
	if (stored) {
		remember(priceMemory, key, stored);
		return stored;
	}

	const lookup = await lookupItadGameId(input);
	if (lookup.status === "error") return priceMemory.get(key)?.value ?? [];
	if (lookup.status === "miss") {
		remember(priceMemory, key, []);
		await writeRedis(key, [], PRICE_TTL_SEC);
		return [];
	}

	const deals = await fetchItadPrices(lookup.id, country);
	if (!deals) return priceMemory.get(key)?.value ?? [];
	remember(priceMemory, key, deals);
	await writeRedis(key, deals, PRICE_TTL_SEC);
	return deals;
}

/**
 * A country the app cannot price comes back as an empty list, not an error.
 * One US retry fills that gap. The currency stays the one IsThereAnyDeal sent.
 */
async function fetchItadPrices(
	gameId: string,
	country: string,
): Promise<GameStoreOffer[] | null> {
	const load = (code: string) =>
		itadJson<{ deals?: ItadShopDeal[] }[]>(
			`/games/prices/v3?country=${code}&vouchers=true`,
			[gameId],
		);
	const rows = await load(country);
	if (!rows.ok) return null;
	const deals = mapItadDeals(rows.data[0]?.deals ?? []);
	if (deals.length > 0 || country === "US") return deals;
	const fallback = await load("US");
	if (!fallback.ok) return deals;
	const usDeals = mapItadDeals(fallback.data[0]?.deals ?? []);
	return usDeals.length > 0 ? usDeals : deals;
}

/**
 * Shop prices for one title. Empty when the API key is unset or the lookup
 * misses. Concurrent views of the same title share one request.
 */
export async function loadItadGameOffers(input: {
	title: string;
	steamAppId: number | null;
	country: string | null;
}): Promise<GameStoreOffer[]> {
	if (!itadApiKey()) return [];
	const key = priceCacheKey({
		...input,
		country: itadCountry(input.country),
	});
	const pending = priceInflight.get(key);
	if (pending) return pending;
	const promise = loadItadGameOffersUncached(input).finally(() => {
		priceInflight.delete(key);
	});
	priceInflight.set(key, promise);
	return promise;
}

/** Regions the GG.deals prices API accepts. Anything else falls back to the US. */
const GG_DEALS_REGIONS = new Set([
	"au",
	"be",
	"br",
	"ca",
	"ch",
	"de",
	"dk",
	"es",
	"eu",
	"fi",
	"fr",
	"gb",
	"ie",
	"it",
	"nl",
	"no",
	"pl",
	"se",
	"us",
]);

const GG_DEALS_API = "https://api.gg.deals/v1/prices/by-steam-app-id/";
const GG_PRICE_TTL_SEC = 60 * 60;
const GG_MISS_TTL_SEC = 12 * 60 * 60;

type GgMemory = {
	at: number;
	offers: GameStoreOffer[];
	ttlSec: number;
};

const ggMemory = new Map<string, GgMemory>();
const ggInflight = new Map<string, Promise<GameStoreOffer[]>>();

export type GgDealsPricePayload = {
	url?: string | null;
	prices?: {
		currentRetail?: string | null;
		currentKeyshops?: string | null;
		historicalRetail?: string | null;
		historicalKeyshops?: string | null;
		currency?: string | null;
	} | null;
} | null;

export function ggDealsRegion(country: string | null): string {
	const code = country?.trim().toLowerCase() ?? "";
	if (code === "uk") return "gb";
	if (GG_DEALS_REGIONS.has(code)) return code;
	return "us";
}

/** Keep the game page URL GG.deals returned. Other hosts are dropped. */
export function ggDealsGameUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.protocol !== "https:") return null;
		if (url.hostname !== "gg.deals") return null;
		if (url.pathname.length <= 1) return null;
		return raw;
	} catch {
		return null;
	}
}

function formatGgAmount(
	raw: string | null | undefined,
	currency: string | null | undefined,
): string | null {
	if (!raw || !currency) return null;
	const amount = Number(raw);
	if (!Number.isFinite(amount)) return null;
	try {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency,
		}).format(amount);
	} catch {
		return null;
	}
}

/** Lowest official-store and keyshop prices, plus each historical low. */
export function mapGgDealsPrices(game: GgDealsPricePayload): GameStoreOffer[] {
	if (!game?.prices) return [];
	const currency = game.prices.currency;
	const href = ggDealsGameUrl(game.url);
	const rows = [
		{
			id: "gg-retail",
			name: "Official stores",
			current: game.prices.currentRetail,
			historical: game.prices.historicalRetail,
		},
		{
			id: "gg-keyshops",
			name: "Keyshops",
			current: game.prices.currentKeyshops,
			historical: game.prices.historicalKeyshops,
		},
	];
	const offers: GameStoreOffer[] = [];
	for (const row of rows) {
		const priceText = formatGgAmount(row.current, currency);
		if (!priceText) continue;
		offers.push({
			id: row.id,
			storeName: row.name,
			logoUrl: null,
			priceText,
			savingsPercent: null,
			href,
			couponCode: null,
			historicalPriceText: formatGgAmount(row.historical, currency),
			source: "ggdeals",
		});
	}
	return offers;
}

function ggApiKey(): string | null {
	const key = env.GG_DEALS_API_KEY?.trim();
	return key ? key : null;
}

function ggCacheKey(steamAppId: number, region: string): string {
	return `sense:ggdeals:prices:v1:steam:${steamAppId}:${region}`;
}

function freshGg(key: string): GameStoreOffer[] | undefined {
	const entry = ggMemory.get(key);
	if (!entry) return undefined;
	if (Date.now() - entry.at >= entry.ttlSec * 1000) return undefined;
	return entry.offers;
}

async function fetchGgDealsPrices(
	steamAppId: number,
	region: string,
): Promise<GameStoreOffer[] | null> {
	const key = ggApiKey();
	if (!key) return null;
	const url = new URL(GG_DEALS_API);
	url.searchParams.set("ids", String(steamAppId));
	url.searchParams.set("region", region);
	url.searchParams.set("key", key);
	try {
		const res = await fetch(url, {
			headers: { Accept: "application/json", "User-Agent": "Sense/1.0" },
		});
		if (res.status === 429) {
			console.error(
				`[gg.deals] rate limited steam=${steamAppId} remaining=${res.headers.get("x-ratelimit-remaining") ?? "unknown"}`,
			);
			return null;
		}
		if (!res.ok) {
			console.error(`[gg.deals] steam=${steamAppId} ${res.status}`);
			return null;
		}
		const body = (await res.json()) as {
			success?: boolean;
			data?: Record<string, GgDealsPricePayload>;
		};
		if (!body.success) return null;
		return mapGgDealsPrices(body.data?.[String(steamAppId)] ?? null);
	} catch (error) {
		console.error(`[gg.deals] steam=${steamAppId} failed`, error);
		return null;
	}
}

async function loadGgDealsGameOffersUncached(
	steamAppId: number,
	country: string | null,
): Promise<GameStoreOffer[]> {
	const region = ggDealsRegion(country);
	const key = ggCacheKey(steamAppId, region);
	const memory = freshGg(key);
	if (memory) return memory;
	const stored = await readRedis<{ offers: GameStoreOffer[] }>(key);
	if (stored && Array.isArray(stored.offers)) {
		ggMemory.set(key, {
			at: Date.now(),
			offers: stored.offers,
			ttlSec: stored.offers.length > 0 ? GG_PRICE_TTL_SEC : GG_MISS_TTL_SEC,
		});
		return stored.offers;
	}
	const offers = await fetchGgDealsPrices(steamAppId, region);
	if (!offers) return freshGg(key) ?? [];
	const ttlSec = offers.length > 0 ? GG_PRICE_TTL_SEC : GG_MISS_TTL_SEC;
	ggMemory.set(key, { at: Date.now(), offers, ttlSec });
	await writeRedis(key, { offers }, ttlSec);
	return offers;
}

/**
 * Lowest official and keyshop prices for a Steam app.
 * Empty when the key is unset, the app id is missing, or the call fails.
 * A failed call is not stored, so the next view can try again.
 */
export async function loadGgDealsGameOffers(input: {
	steamAppId: number | null;
	country: string | null;
}): Promise<GameStoreOffer[]> {
	if (!ggApiKey() || input.steamAppId == null) return [];
	const key = ggCacheKey(input.steamAppId, ggDealsRegion(input.country));
	const pending = ggInflight.get(key);
	if (pending) return pending;
	const steamAppId = input.steamAppId;
	const promise = loadGgDealsGameOffersUncached(
		steamAppId,
		input.country,
	).finally(() => {
		ggInflight.delete(key);
	});
	ggInflight.set(key, promise);
	return promise;
}
