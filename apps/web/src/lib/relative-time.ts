const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
	["year", 365 * 24 * 3600],
	["month", 30 * 24 * 3600],
	["week", 7 * 24 * 3600],
	["day", 24 * 3600],
	["hour", 3600],
	["minute", 60],
];

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "2 hours ago" for device cards; "Just now" under a minute. */
export function formatRelativeTime(
	iso: string,
	now: Date = new Date(),
): string {
	const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
	for (const [unit, size] of UNITS) {
		if (Math.abs(seconds) >= size)
			return RELATIVE.format(Math.round(seconds / size), unit);
	}
	return "Just now";
}
