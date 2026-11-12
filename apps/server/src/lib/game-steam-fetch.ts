import type {
	SteamAppDetailsPayload,
	SteamReviewsPage,
} from "./game-steam-map";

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
