/**
 * Games the patron marked "Not interested" in the /games hero, kept on this
 * device. The server has no game dismissals yet, so picks are filtered here.
 */

const STORAGE_KEY = "still:games-for-you-dismissed:v1";
/** Oldest dismissals drop off past this, so storage stays small. */
const MAX_DISMISSED = 200;

function isGameId(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function readIds(): number[] {
	if (typeof window === "undefined") return [];
	try {
		const parsed: unknown = JSON.parse(
			window.localStorage.getItem(STORAGE_KEY) ?? "[]",
		);
		return Array.isArray(parsed) ? parsed.filter(isGameId) : [];
	} catch {
		return [];
	}
}

export function readGamesForYouDismissed(): ReadonlySet<number> {
	return new Set(readIds());
}

export function rememberGamesForYouDismissed(igdbId: number): void {
	if (typeof window === "undefined" || !isGameId(igdbId)) return;
	const next = [...readIds().filter((id) => id !== igdbId), igdbId].slice(
		-MAX_DISMISSED,
	);
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {
		// Storage full or blocked: the pick is still hidden for this visit.
	}
}
