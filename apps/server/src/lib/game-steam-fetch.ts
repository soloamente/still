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

/** Strip basic HTML tags from Steam community review markup. */
function stripHtmlTags(raw: string): string {
	return raw
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/g, " ")
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&#(\d+);/g, (_, code) =>
			String.fromCharCode(Number.parseInt(code, 10)),
		)
		.trim();
}

/** Parse a patron's direct `recommended/{appId}?json=1` response (JSON or HTML). */
export function parsePatronSteamRecommendedHttpBody(
	body: string,
	steamId: string,
): PatronSteamReviewLookup {
	const trimmed = body.trim();
	if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
		let json: unknown;
		try {
			json = JSON.parse(trimmed);
		} catch {
			return { kind: "unusable" };
		}
		return parsePatronSteamRecommendedJson(json, steamId);
	}

	if (!trimmed.includes("<html")) {
		return { kind: "unusable" };
	}
	// Steam returns profile HTML when the patron has no review for this app.
	if (!body.includes('id="ReviewText"')) {
		return { kind: "none" };
	}
	const recommendationMatch = body.match(/RecommendationVoteUpBtn(\d+)/);
	const reviewMatch = body.match(/id="ReviewText"[^>]*>([\s\S]*?)<\/div>/i);
	if (!recommendationMatch?.[1]) {
		return { kind: "unusable" };
	}
	const mapped = mapOwnSteamReview(
		{
			reviews: [
				{
					recommendationid: recommendationMatch[1],
					review: reviewMatch?.[1] ? stripHtmlTags(reviewMatch[1]) : "",
					author: { steamid: steamId },
				},
			],
		},
		steamId,
	);
	if (!mapped) return { kind: "unusable" };
	return { kind: "found", mapped };
}

export function parsePatronSteamRecommendedJson(
	json: unknown,
	steamId: string,
): PatronSteamReviewLookup {
	if (!json || typeof json !== "object") {
		return { kind: "unusable" };
	}
	const record = json as Record<string, unknown>;
	if (record.success === false || record.success === 0) {
		return { kind: "none" };
	}
	if (Array.isArray(record.reviews)) {
		const mapped = mapOwnSteamReview(
			{ reviews: record.reviews as SteamReviewsPage["reviews"] },
			steamId,
		);
		return mapped ? { kind: "found", mapped } : { kind: "none" };
	}
	const page = steamPatronRecommendedJsonToPage(record);
	if (!page) {
		return Object.keys(record).length === 0
			? { kind: "none" }
			: { kind: "unusable" };
	}
	const mapped = mapOwnSteamReview(page, steamId);
	if (!mapped) return { kind: "none" };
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
