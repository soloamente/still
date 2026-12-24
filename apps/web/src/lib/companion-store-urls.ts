/** The live listing. Edge can install from it too. */
export const COMPANION_CHROME_STORE_URL =
	"https://chromewebstore.google.com/detail/sense-companion/dinlmnoiacpifphfclnojajijmpgcnnl";

/** Set NEXT_PUBLIC_COMPANION_CHROME_STORE_URL to point somewhere else. */
export function companionChromeStoreUrl(): string {
	const value = process.env.NEXT_PUBLIC_COMPANION_CHROME_STORE_URL?.trim();
	return value && value.length > 0 ? value : COMPANION_CHROME_STORE_URL;
}

/** Optional: there is no Edge Add-ons listing yet. */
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
