/** Patron-facing labels for IGDB platform groups stored on `game.platforms`. */
const GAME_PLATFORM_LABELS: Record<string, string> = {
	pc: "PC",
	playstation: "PlayStation",
	xbox: "Xbox",
	nintendo: "Nintendo",
	other: "Other",
};

export function labelForGamePlatformGroup(group: string): string {
	return GAME_PLATFORM_LABELS[group] ?? group;
}

/** IGDB platform name → what the page shows: PC splits into its OSes. */
function displayNameForIgdbPlatform(name: string): string {
	const trimmed = name.trim();
	if (/windows|^pc\b/i.test(trimmed)) return "Windows";
	if (/^mac$|macos|os x/i.test(trimmed)) return "macOS";
	if (/linux|steamos/i.test(trimmed)) return "Linux";
	return trimmed;
}

/**
 * Platform names for the Info tab: Windows, macOS and Linux stay separate
 * (not one "PC"); consoles keep their names so their brand mark collapses
 * them. Falls back to the stored groups when IGDB names are missing.
 */
export function gamePlatformDisplayNames(
	igdbPlatformNames: readonly string[],
	groups: readonly string[],
): string[] {
	const names = igdbPlatformNames.length
		? igdbPlatformNames.map(displayNameForIgdbPlatform)
		: groups.map(labelForGamePlatformGroup);
	return [...new Set(names.filter(Boolean))];
}
