import {
	type CinemaCardData,
	type CinemaCardLevelId,
	currentCinemaCardLevel,
} from "./levels";

/** Fires after a film is saved to the diary for the first time, not on a rewatch. */
export const FILM_LOGGED_EVENT = "still:film-logged";

const ANNOUNCED_KEY = "still:cinema-card-announced:v1";

export interface CinemaCardUpgrade {
	/** Null for the very first ticket. */
	from: CinemaCardLevelId | null;
	to: CinemaCardLevelId;
}

/**
 * The upgrade to announce, if any. On a device that never announced one, only a
 * film landing exactly on a threshold counts, so old diaries stay quiet.
 */
export function findCinemaCardUpgrade(
	card: CinemaCardData,
	announced: CinemaCardLevelId | null,
): CinemaCardUpgrade | null {
	const current = currentCinemaCardLevel(card);
	if (!current) return null;
	const order = card.levels.map((level) => level.id);
	const rank = order.indexOf(current.id);
	if (announced) {
		return rank > order.indexOf(announced)
			? { from: announced, to: current.id }
			: null;
	}
	if (card.films !== current.films) return null;
	return { from: order[rank - 1] ?? null, to: current.id };
}

export function readAnnouncedLevel(handle: string): CinemaCardLevelId | null {
	try {
		return localStorage.getItem(
			`${ANNOUNCED_KEY}:${handle}`,
		) as CinemaCardLevelId | null;
	} catch {
		return null;
	}
}

/** Keeps the highest level, so deleting and re-adding a film never repeats it. */
export function markLevelAnnounced(handle: string, card: CinemaCardData): void {
	const current = currentCinemaCardLevel(card);
	if (!current) return;
	const order = card.levels.map((level) => level.id);
	const known = readAnnouncedLevel(handle);
	if (known && order.indexOf(known) >= order.indexOf(current.id)) return;
	try {
		localStorage.setItem(`${ANNOUNCED_KEY}:${handle}`, current.id);
	} catch {
		// Private mode or full storage: the message may show once more.
	}
}
