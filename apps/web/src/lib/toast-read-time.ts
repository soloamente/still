import type { ToastType } from "@ui-sdk/core/toast";

const NOTICE_MS = 1800;
const MS_PER_CHARACTER = 55;
const MIN_MS = 4000;
const MAX_MS = 10_000;
const LOUD_FACTOR = 1.5;
const LOUD_MAX_MS = 15_000;
const MIN_WITH_ACTION_MS = 6000;

/**
 * How long a toast stays, from what it says: time to notice it plus time to
 * read it, and longer still when there is a button to reach. Errors and
 * warnings get half as long again. Loading toasts stay until the work is done.
 */
export function toastReadTime(
	text: string,
	type: ToastType = "default",
	hasAction = false,
): number {
	if (type === "loading") return Number.POSITIVE_INFINITY;
	const length = text.replace(/\s+/g, " ").trim().length;
	const least = hasAction ? MIN_WITH_ACTION_MS : MIN_MS;
	const base = Math.min(
		MAX_MS,
		Math.max(least, NOTICE_MS + MS_PER_CHARACTER * length),
	);
	const isLoud = type === "error" || type === "warning";
	return isLoud ? Math.min(LOUD_MAX_MS, base * LOUD_FACTOR) : base;
}
