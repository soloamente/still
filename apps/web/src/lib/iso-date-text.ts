/** Eden hands date-like JSON strings over as `Date`; this reads either as ISO text. */
export function isoDateText(value: string | Date | null | undefined): string {
	if (!value) return "";
	if (typeof value === "string") return value;
	return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}
