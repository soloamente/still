/**
 * Suggesting diary entries from Steam playtime. Steam has no "finished" flag,
 * so the status is a guess the patron confirms before any log is written.
 */

export type SteamDiaryStatus = "playing" | "finished" | "dropped";

export type SteamDiaryDecision = "imported" | "skipped";

/** Under an hour reads as "tried it", not a diary entry. */
export const STEAM_DIARY_MIN_MINUTES = 60;
/** Played this recently → still playing. */
export const STEAM_DIARY_RECENT_DAYS = 14;
/** Not opened for this long, below time to beat → dropped. */
export const STEAM_DIARY_STALE_DAYS = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

export function suggestSteamDiaryStatus(input: {
	playtimeMinutes: number;
	lastPlayedAt: Date | null;
	/** IGDB main-story time to beat in hours, when known. */
	mainStoryHours: number | null;
	now: Date;
}): SteamDiaryStatus | null {
	if (input.playtimeMinutes < STEAM_DIARY_MIN_MINUTES) return null;
	const hours = input.playtimeMinutes / 60;
	if (input.mainStoryHours != null && input.mainStoryHours > 0) {
		if (hours >= input.mainStoryHours) return "finished";
	}
	if (input.lastPlayedAt) {
		const daysAgo =
			(input.now.getTime() - input.lastPlayedAt.getTime()) / DAY_MS;
		if (daysAgo <= STEAM_DIARY_RECENT_DAYS) return "playing";
		if (daysAgo >= STEAM_DIARY_STALE_DAYS) return "dropped";
	}
	return "playing";
}

/**
 * Whether to put this game in front of the patron. Never asked → ask.
 * Skipped → ask again only once the guess becomes `finished` (they beat it later).
 * Imported → never (the diary log exists, or they removed it on purpose).
 */
export function shouldAskAboutSteamGame(input: {
	suggestion: SteamDiaryStatus | null;
	decision: string | null;
	decidedStatus: string | null;
}): boolean {
	if (input.suggestion == null) return false;
	if (input.decision == null) return true;
	if (input.decision === "skipped") {
		return (
			input.suggestion === "finished" && input.decidedStatus !== "finished"
		);
	}
	return false;
}

export function isSteamDiaryStatus(value: unknown): value is SteamDiaryStatus {
	return value === "playing" || value === "finished" || value === "dropped";
}

/** Patron Steam playtime in diary hours (one decimal). */
export function steamPlaytimeHours(minutes: number): number {
	return Math.round((minutes / 60) * 10) / 10;
}
