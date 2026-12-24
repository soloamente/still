/**
 * "Coming soon" copy for the detail hero pill when a show has not premiered
 * or a game is not out yet. Films use `movieNotYetAvailableCopy` instead,
 * which also knows about regional theatrical and digital releases.
 */

const UNRELEASED_STATUSES = new Set([
	"Rumored",
	"Planned",
	"In Production",
	"Post Production",
	"Pilot",
]);

export type UpcomingReleaseNotice = {
	lead: "Coming soon";
	/** "Premieres Jan 14, 2027" — null when only the status says it is unreleased. */
	when: string | null;
};

function dayKey(raw: unknown): string | null {
	// API clients may hand over a Date for date-like JSON strings.
	if (raw instanceof Date)
		return Number.isNaN(raw.getTime()) ? null : raw.toISOString().slice(0, 10);
	const trimmed = typeof raw === "string" ? raw.trim() : null;
	if (!trimmed || trimmed.length < 10) return null;
	const key = trimmed.slice(0, 10);
	return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

function formatDay(key: string): string {
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	}).format(new Date(`${key}T00:00:00Z`));
}

export function upcomingReleaseNotice({
	releaseDate,
	status = null,
	verb,
	now = new Date(),
}: {
	releaseDate: string | Date | null | undefined;
	status?: string | null;
	/** Lead verb for the dated line: "Premieres" (TV) or "Releases" (games). */
	verb: string;
	now?: Date;
}): UpcomingReleaseNotice | null {
	const key = dayKey(releaseDate);
	if (key) {
		const today = now.toISOString().slice(0, 10);
		return key > today
			? { lead: "Coming soon", when: `${verb} ${formatDay(key)}` }
			: null;
	}
	return status && UNRELEASED_STATUSES.has(status)
		? { lead: "Coming soon", when: null }
		: null;
}
