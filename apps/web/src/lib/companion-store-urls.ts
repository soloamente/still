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

/**
 * Sense Discord Helper download (apps/sense-discord-helper, published to
 * public/downloads by its build.ps1 -Publish). Until set, the page says the
 * helper is coming soon instead of linking a file that is not there.
 */
export function companionDiscordHelperUrl(): string | null {
	const value = process.env.NEXT_PUBLIC_COMPANION_DISCORD_HELPER_URL?.trim();
	return value && value.length > 0 ? value : null;
}
