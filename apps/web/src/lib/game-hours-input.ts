/** Hours on a game log are stored with one decimal (`log.game_hours`). */
export const GAME_HOURS_MAX = 99_999;

const PLAIN_HOURS = /^(\d+(?:\.\d*)?|\.\d+)\s*(?:h|hrs?|hours?)?$/;
const HOURS_AND_MINUTES =
	/^(\d+)\s*(?:h|hrs?|hours?)\s*(\d+)\s*(?:m|mins?|minutes?)?$/;
const MINUTES_ONLY = /^(\d+)\s*(?:m|mins?|minutes?)$/;
const CLOCK = /^(\d+):([0-5]\d)$/;
const THOUSANDS = /^\d{1,3}(?:,\d{3})+(?!\d)/;

function toStoredHours(hours: number): number {
	return Math.min(Math.round(hours * 10) / 10, GAME_HOURS_MAX);
}

/** Reads pasted text such as `42`, `12,5`, `1,200 hours` or `1h 30m`; `null` when it isn't a playtime. */
export function parseGameHoursText(raw: string): number | null {
	const trimmed = raw.trim().toLowerCase();
	const text = THOUSANDS.test(trimmed)
		? trimmed.replaceAll(",", "")
		: trimmed.replace(",", ".");

	const plain = PLAIN_HOURS.exec(text);
	if (plain) return toStoredHours(Number(plain[1]));

	const both = HOURS_AND_MINUTES.exec(text) ?? CLOCK.exec(text);
	if (both) return toStoredHours(Number(both[1]) + Number(both[2]) / 60);

	const minutes = MINUTES_ONLY.exec(text);
	return minutes ? toStoredHours(Number(minutes[1]) / 60) : null;
}

export function gameHoursFromLog(
	stored: string | null | undefined,
): number | null {
	return stored ? parseGameHoursText(stored) : null;
}

export function formatGameHoursInput(hours: number | null): string {
	return hours === null ? "" : String(toStoredHours(hours));
}

/**
 * The number input moves in whole hours and snaps to them when you leave it.
 * Keep the half hour that was typed, and treat stepping down to 0 as "no hours".
 */
export function settleGameHours(
	current: number | null,
	next: number | null,
	reason: string,
): number | null {
	if (reason === "input-change" || next === null) return next;
	if (reason === "input-commit") {
		const isOnlySnapping = current !== null && Math.abs(next - current) < 1;
		return toStoredHours(isOnlySnapping ? current : next);
	}
	return next === 0 ? null : next;
}

/** Dragging moves in whole hours from where it started; reaching 0 empties the field. */
export function dragGameHours(
	start: number | null,
	steps: number,
): number | null {
	if (steps === 0) return start;
	const from = steps > 0 ? Math.floor(start ?? 0) : Math.ceil(start ?? 0);
	const next = Math.min(from + steps, GAME_HOURS_MAX);
	return next > 0 ? next : null;
}

/** `null` clears hours saved earlier; with nothing to clear, the field is left out. */
export function gameHoursPayload(
	hours: number | null,
	stored: string | null | undefined,
): { gameHours?: number | null } {
	if (hours !== null) return { gameHours: hours };
	return gameHoursFromLog(stored) === null ? {} : { gameHours: null };
}
