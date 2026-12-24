import { cookies } from "next/headers";

import { serverApi } from "@/lib/server-api";
import type { TasteMatchedDiscoveryPayload } from "@/lib/taste-matched-discovery";
import type { TodayCirclePayload } from "@/lib/today-circle";
import {
	parseTodayPickCookie,
	todayPickCookieName,
} from "@/lib/today-pick-cookie";
import { TODAY_TZ_COOKIE, type TodayWeekPulse } from "@/lib/today-week-pulse";
import { traceTiming } from "@/lib/trace-timing";

export type TodayWeekRead = {
	pulse: TodayWeekPulse | null;
	/** Zone the pulse was computed in — the client refetches when the device differs. */
	timeZone: string;
};

/** Client catalogue for Today. Movie reads stay parameter-free; TV adds `media=tv`. */
export type TodayMedia = "movie" | "tv";

/**
 * In-flight Today reads. Started by the `/home` page shell (before auth, profile,
 * and catalogue waves) and awaited inside each card's own Suspense boundary.
 * Every promise resolves — failures become `null` so a card shows its error UI.
 */
export type TodayOnSenseReads = {
	pick: Promise<TasteMatchedDiscoveryPayload | null>;
	week: Promise<TodayWeekRead>;
	circle: Promise<TodayCirclePayload | null>;
};

function decodeCookieTimeZone(raw: string | undefined): string {
	if (!raw) return "UTC";
	try {
		return decodeURIComponent(raw);
	} catch {
		// Malformed cookie — server also normalizes unknown zones to UTC.
		return "UTC";
	}
}

/** Zone the device last reported. UTC on a first visit. */
export async function readTodayTimeZone(): Promise<string> {
	const store = await cookies();
	return decodeCookieTimeZone(store.get(TODAY_TZ_COOKIE)?.value);
}

/** Pick this browser last showed today, if it told us (`today-pick-cookie`). */
export async function readTodayPickHint(
	media: TodayMedia,
	dayKey: string,
): Promise<number | null> {
	const store = await cookies();
	return parseTodayPickCookie(
		store.get(todayPickCookieName(media))?.value,
		dayKey,
	);
}

export async function fetchTodayPick(
	media: TodayMedia = "movie",
): Promise<TasteMatchedDiscoveryPayload | null> {
	const api = await serverApi();
	// Movie for-you stays the call with no query. `media=tv` is the only filter.
	const request =
		media === "tv"
			? api.api.taste["for-you"].get({ query: { media: "tv" } })
			: api.api.taste["for-you"].get();
	return traceTiming("home", "taste for-you", () =>
		request
			.then((res) => {
				if (res.error || !res.data) return null;
				return res.data as TasteMatchedDiscoveryPayload;
			})
			.catch(() => null),
	);
}

/** Week pulse in the device-timezone cookie (UTC on first visit). */
export async function fetchTodayWeek(
	media: TodayMedia = "movie",
): Promise<TodayWeekRead> {
	const timeZone = await readTodayTimeZone();
	const api = await serverApi();
	const pulse = await traceTiming("home", "today week", () =>
		api.api.today.week
			.get({
				query:
					media === "tv" ? { tz: timeZone, media: "tv" } : { tz: timeZone },
			})
			.then((res) => {
				if (res.error || !res.data) return null;
				return res.data as TodayWeekPulse;
			})
			.catch(() => null),
	);
	return { pulse, timeZone };
}

export async function fetchTodayCircle(
	media: TodayMedia = "movie",
): Promise<TodayCirclePayload | null> {
	const api = await serverApi();
	const request =
		media === "tv"
			? api.api.today.circle.get({ query: { media: "tv" } })
			: api.api.today.circle.get();
	return traceTiming("home", "today circle", () =>
		request
			.then((res) => {
				if (res.error || !res.data) return null;
				return res.data as TodayCirclePayload;
			})
			.catch(() => null),
	);
}

export type TodayPickReads = {
	movie: TodayOnSenseReads;
	tv: TodayOnSenseReads;
};

function settledTodayShell(media: TodayMedia): TodayOnSenseReads {
	return {
		pick: fetchTodayPick(media),
		week: Promise.resolve({ pulse: null, timeZone: "UTC" }),
		circle: Promise.resolve(null),
	};
}

/** Hero only. Week and circle are not requested on the combined Movies page. */
export function startTodayPickReads(): TodayPickReads {
	return {
		movie: settledTodayShell("movie"),
		tv: settledTodayShell("tv"),
	};
}

export function startTodayOnSenseReads(
	media: TodayMedia = "movie",
): TodayOnSenseReads {
	return {
		pick: fetchTodayPick(media),
		week: fetchTodayWeek(media),
		circle: fetchTodayCircle(media),
	};
}
