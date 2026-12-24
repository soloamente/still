import { labelForGamePlatformGroup } from "@/lib/game-platform-labels";
import { formatGameHours } from "@/lib/game-time-to-beat";
import { patronLogPosterCaption } from "@/lib/patron-log-poster-caption";

const STATUS_LABEL = {
	playing: "Playing",
	finished: "Finished",
	dropped: "Dropped",
} as const;

export interface GameLogCaptionSource {
	/** Stored tenths (0–100). */
	rating: number | null;
	gameStatus: keyof typeof STATUS_LABEL | null;
	gameHours: string | null;
	gamePlatform: string | null;
}

export interface GameLogCaption {
	caption: string;
	subline: string | null;
}

/** "21.9 h · PC", or null when neither is known. */
export function gamePlayedLine(
	hours: number | null,
	platform: string | null,
): string | null {
	const parts = [
		hours != null && hours > 0 ? formatGameHours(hours) : null,
		platform ? labelForGamePlatformGroup(platform) : null,
	].filter(Boolean);
	return parts.length ? parts.join(" · ") : null;
}

/**
 * Text over a logged game's poster: the score leads when there is one, then
 * status and hours. A game without a score leads with its status, then hours
 * and platform.
 */
export function gameLogCaption(log: GameLogCaptionSource): GameLogCaption {
	const status = STATUS_LABEL[log.gameStatus ?? "playing"];
	const hours = log.gameHours ? Number(log.gameHours) : null;
	const score = patronLogPosterCaption({ rating: log.rating });
	if (!score) {
		return {
			caption: status,
			subline: gamePlayedLine(hours, log.gamePlatform),
		};
	}
	// The platform would be cut off here: the line already holds the status.
	const played = gamePlayedLine(hours, null);
	return { caption: score, subline: played ? `${status} · ${played}` : status };
}
