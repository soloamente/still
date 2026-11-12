import {
	mapOwnSteamReview,
	type SteamAppDetailsPayload,
	type SteamReviewsPage,
	steamPatronRecommendedJsonToPage,
} from "./game-steam-map";

export type PatronSteamReviewLookup =
	| { kind: "found"; mapped: { recommendationId: string; body: string } }
	| { kind: "none" }
	| { kind: "unusable" };

/** Parse a patron's direct `recommended/{appId}?json=1` response (JSON only). */
export function parsePatronSteamRecommendedHttpBody(
	body: string,
	steamId: string,
): PatronSteamReviewLookup {
	const trimmed = body.trim();
	if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
		return { kind: "unusable" };
	}
	let json: unknown;
	try {
		json = JSON.parse(trimmed);
	} catch {
		return { kind: "unusable" };
	}
	return parsePatronSteamRecommendedJson(json, steamId);
}

export function parsePatronSteamRecommendedJson(
	json: unknown,
	steamId: string,
): PatronSteamReviewLookup {
	if (json == null || typeof json !== "object") {
		return { kind: "unusable" };
	}
	// Only `{ reviews: [] }` means "no review"; a bare array is not that shape.
	if (Array.isArray(json)) {
		return { kind: "unusable" };
	}
	const record = json as Record<string, unknown>;
	if (Array.isArray(record.reviews)) {
		if (record.reviews.length === 0) {
			return { kind: "none" };
		}
		const mapped = mapOwnSteamReview(
			{ reviews: record.reviews as SteamReviewsPage["reviews"] },
			steamId,
		);
		return mapped ? { kind: "found", mapped } : { kind: "unusable" };
	}
	const page = steamPatronRecommendedJsonToPage(record);
	if (!page) {
		return { kind: "unusable" };
	}
	const mapped = mapOwnSteamReview(page, steamId);
	if (!mapped) return { kind: "unusable" };
	return { kind: "found", mapped };
}

/**
 * Load this patron's own Steam review for one app — not the store helpfulness page.
 * Throws when Steam is unreachable or the payload cannot be trusted.
 */
export async function fetchPatronSteamReviewForApp(
	steamId: string,
	steamAppId: number,
): Promise<{ recommendationId: string; body: string } | null> {
	const url = new URL(
		`https://steamcommunity.com/profiles/${steamId}/recommended/${steamAppId}`,
	);
	url.searchParams.set("json", "1");
	const res = await fetch(url, { headers: { Accept: "application/json" } });
	if (!res.ok) {
		throw new Error(`Steam patron review HTTP ${res.status}`);
	}
	const text = await res.text();
	const parsed = parsePatronSteamRecommendedHttpBody(text, steamId);
	if (parsed.kind === "unusable") {
		throw new Error("Steam patron review response unusable");
	}
	if (parsed.kind === "none") {
		return null;
	}
	return parsed.mapped;
}

/** Steam Store appdetails — network failures degrade to null like non-OK responses. */
export async function fetchSteamAppDetails(
	steamAppId: number,
	region: string,
): Promise<SteamAppDetailsPayload | null> {
	try {
		const url = new URL("https://store.steampowered.com/api/appdetails");
		url.searchParams.set("appids", String(steamAppId));
		url.searchParams.set("cc", region.toLowerCase());
		const res = await fetch(url, { headers: { Accept: "application/json" } });
		if (!res.ok) return null;
		const json = (await res.json()) as Record<
			string,
			{ success?: boolean; data?: SteamAppDetailsPayload }
		>;
		const entry = json[String(steamAppId)];
		if (!entry?.success || !entry.data) return null;
		return entry.data;
	} catch {
		return null;
	}
}

/** Store reviews for a Steam app — throws when the network fails (log publish surfaces a note). */
export async function fetchSteamReviewsForApp(
	steamAppId: number,
): Promise<SteamReviewsPage> {
	const url = new URL(
		`https://store.steampowered.com/appreviews/${steamAppId}`,
	);
	url.searchParams.set("json", "1");
	url.searchParams.set("filter", "all");
	url.searchParams.set("language", "all");
	url.searchParams.set("review_type", "all");
	url.searchParams.set("purchase_type", "all");
	url.searchParams.set("num_per_page", "100");
	const res = await fetch(url, { headers: { Accept: "application/json" } });
	if (!res.ok) {
		throw new Error(`Steam reviews HTTP ${res.status}`);
	}
	const json = (await res.json()) as {
		success?: number;
		reviews?: SteamReviewsPage["reviews"];
	};
	if (json.success !== 1) {
		throw new Error("Steam reviews response not successful");
	}
	return { reviews: json.reviews ?? [] };
}
