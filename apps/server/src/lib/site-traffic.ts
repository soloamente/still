/**
 * Cookieless, aggregate-only site traffic for the staff dashboard.
 *
 * Each page view bumps a few per-day counters in Redis (Upstash; in-memory in
 * dev). Nothing identifies a visitor: no user id, no IP, no cookie — only the
 * route pattern (`/movies/:id`, never the id), the referrer's host, the device
 * class and whether the view was signed in or opened a new tab session.
 * Counters expire after `RETENTION_DAYS`, and Postgres is never written.
 */

import { getRealtimeRedis } from "./realtime-redis";

const RETENTION_DAYS = 120;
const KEY_PREFIX = "sense:traffic";
/** Hash fields kept per day; anything past the cap folds into "other". */
const MAX_PATHS_PER_DAY = 400;

export type TrafficDevice = "mobile" | "tablet" | "desktop";

export interface TrafficView {
	path: string;
	referrerHost: string | null;
	device: TrafficDevice;
	isNewSession: boolean;
	isSignedIn: boolean;
}

export interface TrafficDay {
	date: string;
	views: number;
	sessions: number;
	signedInViews: number;
	guestViews: number;
}

export interface TrafficCount {
	key: string;
	count: number;
}

export interface TrafficSummary {
	days: TrafficDay[];
	topPages: TrafficCount[];
	referrers: TrafficCount[];
	devices: TrafficCount[];
}

/** First path segments the app serves; anything else is counted as "other". */
const KNOWN_ROOTS = new Set([
	"",
	"home",
	"games",
	"movies",
	"tv",
	"people",
	"profile",
	"diary",
	"lists",
	"l",
	"saved",
	"watchlist",
	"quotes",
	"journal",
	"achievements",
	"notifications",
	"chat",
	"me",
	"year",
	"compare",
	"pricing",
	"companion",
	"changelog",
	"sign-in",
	"sign-up",
	"onboarding",
	"privacy",
	"terms",
	"cookies",
	"refunds",
	"staff",
]);

/** Segments after these roots are ids or handles, never counted literally. */
const PARAM_NAME_BY_ROOT: Record<string, string> = {
	movies: ":id",
	tv: ":id",
	games: ":id",
	people: ":id",
	lists: ":id",
	l: ":id",
	journal: ":slug",
	profile: ":handle",
	compare: ":handle",
	year: ":param",
};

/**
 * Route pattern for a pathname: `/movies/550?x=1` → `/movies/:id`,
 * `/profile/ana/lists` → `/profile/:handle/lists`. Unknown roots → `other`.
 */
export function normalizeTrafficPath(raw: string): string {
	const pathname = raw.split(/[?#]/, 1)[0] ?? "";
	const segments = pathname.split("/").filter(Boolean).slice(0, 4);
	const root = segments[0] ?? "";
	if (!KNOWN_ROOTS.has(root)) return "other";
	const param = PARAM_NAME_BY_ROOT[root];
	const normalized = segments.map((segment, index) => {
		if (index === 0) return segment;
		if (param && index === 1) return param;
		if (/^\d+$/.test(segment) || /^[0-9a-f-]{20,}$/i.test(segment)) {
			return ":id";
		}
		return /^[a-z][a-z-]{0,30}$/.test(segment) ? segment : ":param";
	});
	return `/${normalized.join("/")}`;
}

/** Host of a referrer URL, or null for same-site, empty or unparseable referrers. */
export function trafficReferrerHost(
	referrer: string | null | undefined,
	siteHost: string | null,
): string | null {
	if (!referrer) return null;
	try {
		const host = new URL(referrer).hostname.replace(/^www\./, "");
		if (!host || (siteHost && host === siteHost.replace(/^www\./, ""))) {
			return null;
		}
		return host.slice(0, 80);
	} catch {
		return null;
	}
}

export function utcDateKey(date: Date): string {
	return date.toISOString().slice(0, 10);
}

function dayKey(date: string, metric: string): string {
	return `${KEY_PREFIX}:${date}:${metric}`;
}

/** Minimal store surface: Upstash in production, a Map in local dev and tests. */
export interface TrafficStore {
	incr(key: string, ttlSec: number): Promise<void>;
	hincr(key: string, field: string, ttlSec: number): Promise<void>;
	hlen(key: string): Promise<number>;
	get(key: string): Promise<number>;
	hgetall(key: string): Promise<Record<string, number>>;
}

export function createMemoryTrafficStore(): TrafficStore {
	const counters = new Map<string, number>();
	const hashes = new Map<string, Map<string, number>>();
	return {
		async incr(key) {
			counters.set(key, (counters.get(key) ?? 0) + 1);
		},
		async hincr(key, field) {
			const hash = hashes.get(key) ?? new Map<string, number>();
			hash.set(field, (hash.get(field) ?? 0) + 1);
			hashes.set(key, hash);
		},
		async hlen(key) {
			return hashes.get(key)?.size ?? 0;
		},
		async get(key) {
			return counters.get(key) ?? 0;
		},
		async hgetall(key) {
			return Object.fromEntries(hashes.get(key) ?? []);
		},
	};
}

let memoryStore: TrafficStore | null = null;

export function getTrafficStore(): TrafficStore {
	const redis = getRealtimeRedis();
	if (!redis) {
		memoryStore ??= createMemoryTrafficStore();
		return memoryStore;
	}
	return {
		async incr(key, ttlSec) {
			await redis.pipeline().incr(key).expire(key, ttlSec).exec();
		},
		async hincr(key, field, ttlSec) {
			await redis.pipeline().hincrby(key, field, 1).expire(key, ttlSec).exec();
		},
		async hlen(key) {
			return Number(await redis.hlen(key)) || 0;
		},
		async get(key) {
			return Number(await redis.get(key)) || 0;
		},
		async hgetall(key) {
			const raw = (await redis.hgetall<Record<string, unknown>>(key)) ?? {};
			return Object.fromEntries(
				Object.entries(raw).map(([field, value]) => [
					field,
					Number(value) || 0,
				]),
			);
		},
	};
}

export async function recordTrafficView(
	view: TrafficView,
	now: Date = new Date(),
	store: TrafficStore = getTrafficStore(),
): Promise<void> {
	const date = utcDateKey(now);
	const ttl = RETENTION_DAYS * 86_400;
	const pagesKey = dayKey(date, "pages");
	const pathField =
		(await store.hlen(pagesKey)) >= MAX_PATHS_PER_DAY ? "other" : view.path;
	await Promise.all([
		store.incr(dayKey(date, "views"), ttl),
		store.incr(dayKey(date, view.isSignedIn ? "signed-in" : "guest"), ttl),
		view.isNewSession ? store.incr(dayKey(date, "sessions"), ttl) : null,
		store.hincr(pagesKey, pathField, ttl),
		store.hincr(dayKey(date, "devices"), view.device, ttl),
		view.referrerHost
			? store.hincr(dayKey(date, "referrers"), view.referrerHost, ttl)
			: null,
	]);
}

function addCounts(into: Map<string, number>, from: Record<string, number>) {
	for (const [key, count] of Object.entries(from)) {
		into.set(key, (into.get(key) ?? 0) + count);
	}
}

function topCounts(counts: Map<string, number>, limit: number): TrafficCount[] {
	return [...counts.entries()]
		.map(([key, count]) => ({ key, count }))
		.sort((a, b) => b.count - a.count)
		.slice(0, limit);
}

/** Oldest first, one entry per UTC day, ending today. */
export function trafficDateKeys(
	days: number,
	now: Date = new Date(),
): string[] {
	return Array.from({ length: days }, (_, index) => {
		const date = new Date(now);
		date.setUTCDate(date.getUTCDate() - (days - 1 - index));
		return utcDateKey(date);
	});
}

export async function readTrafficSummary(
	days: number,
	now: Date = new Date(),
	store: TrafficStore = getTrafficStore(),
): Promise<TrafficSummary> {
	const dates = trafficDateKeys(days, now);
	const pages = new Map<string, number>();
	const referrers = new Map<string, number>();
	const devices = new Map<string, number>();
	const dayRows = await Promise.all(
		dates.map(async (date) => {
			const [
				views,
				sessions,
				signedInViews,
				guestViews,
				dayPages,
				dayReferrers,
				dayDevices,
			] = await Promise.all([
				store.get(dayKey(date, "views")),
				store.get(dayKey(date, "sessions")),
				store.get(dayKey(date, "signed-in")),
				store.get(dayKey(date, "guest")),
				store.hgetall(dayKey(date, "pages")),
				store.hgetall(dayKey(date, "referrers")),
				store.hgetall(dayKey(date, "devices")),
			]);
			addCounts(pages, dayPages);
			addCounts(referrers, dayReferrers);
			addCounts(devices, dayDevices);
			return { date, views, sessions, signedInViews, guestViews };
		}),
	);
	return {
		days: dayRows,
		topPages: topCounts(pages, 15),
		referrers: topCounts(referrers, 10),
		devices: topCounts(devices, 3),
	};
}
