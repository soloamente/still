import { isMeSettingsPath } from "@/lib/movie-detail-return";

/** History state key: how many settings entries sit above the page behind. */
const DEPTH_KEY = "stillSettingsDepth";

export function settingsHistoryState(depth: number): Record<string, number> {
	return { [DEPTH_KEY]: depth };
}

export function readSettingsDepth(state: unknown): number {
	if (typeof state !== "object" || state === null) return 0;
	const depth = (state as Record<string, unknown>)[DEPTH_KEY];
	return typeof depth === "number" && depth > 0 ? depth : 0;
}

/**
 * Address of the page Settings is open over, or `null` when there is none:
 * either Settings is closed, or it was loaded directly and is the page itself.
 */
export function pathBehindSettings(
	pathname: string,
	pageSegments: readonly string[],
): string | null {
	if (!isMeSettingsPath(pathname)) return null;
	const segments = pageSegments.filter((segment) => !segment.startsWith("("));
	if (segments[0] === "me") return null;
	return `/${segments.join("/")}`;
}
