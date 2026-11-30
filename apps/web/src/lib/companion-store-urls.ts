/**
 * Optional public store listings. Until set, the intro page shows Coming soon
 * and still teaches install + pair.
 */
export function companionChromeStoreUrl(): string | null {
	const value = process.env.NEXT_PUBLIC_COMPANION_CHROME_STORE_URL?.trim();
	return value && value.length > 0 ? value : null;
}

export function companionEdgeStoreUrl(): string | null {
	const value = process.env.NEXT_PUBLIC_COMPANION_EDGE_STORE_URL?.trim();
	return value && value.length > 0 ? value : null;
}

/** Published by apps/sense-discord-helper/build.ps1 -Publish into public/downloads. */
export const COMPANION_DISCORD_HELPER_PATH =
	"/downloads/sense-discord-helper.exe";

/**
 * Sense Discord Helper download. Served from this site by default; set
 * NEXT_PUBLIC_COMPANION_DISCORD_HELPER_URL to host it elsewhere.
 */
export function companionDiscordHelperUrl(): string {
	const value = process.env.NEXT_PUBLIC_COMPANION_DISCORD_HELPER_URL?.trim();
	return value && value.length > 0 ? value : COMPANION_DISCORD_HELPER_PATH;
}
