import type { SteamAppDetailsPayload } from "./game-steam-map";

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
