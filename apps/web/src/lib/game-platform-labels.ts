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
