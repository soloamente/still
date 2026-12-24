const MAX_ZONE_LENGTH = 64;

/** True for zones the runtime knows, e.g. `Europe/Rome`. */
export function isValidTimeZone(zone: string): boolean {
	if (!zone || zone.length > MAX_ZONE_LENGTH) return false;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: zone });
		return true;
	} catch {
		return false;
	}
}

export interface LocalDay {
	/** `YYYY-MM-DD` on the person's calendar. */
	date: string;
	/** 0–23 on the person's clock. */
	hour: number;
}

/** Calendar date and hour at `instant` in `zone`; UTC when the zone is missing or unknown. */
export function localDayAt(instant: number, zone: string | null): LocalDay {
	const timeZone = zone && isValidTimeZone(zone) ? zone : "UTC";
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
	}).formatToParts(new Date(instant));
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
	return {
		date: `${get("year")}-${get("month")}-${get("day")}`,
		hour: Number(get("hour")),
	};
}

/** `YYYY-MM-DD` plus `days` (negative to go back). */
export function addDays(day: string, days: number): string {
	const ms = Date.parse(`${day}T00:00:00Z`) + days * 86_400_000;
	return new Date(ms).toISOString().slice(0, 10);
}
