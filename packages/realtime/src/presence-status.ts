import type { RealtimeActivityState } from "./client-protocol";

/** Statuses a person can pick from their own presence dot. */
export const PRESENCE_STATUSES = ["online", "away", "dnd", "offline"] as const;

/** `online` is the default and still turns to away on its own when idle. */
export type PresenceStatus = (typeof PRESENCE_STATUSES)[number];

/** What other people can see. Someone appearing offline is left out instead. */
export type VisiblePresenceState = RealtimeActivityState | "dnd";

/** What a dot can draw. `offline` only ever reaches the person who chose it. */
export type PresenceDotState = VisiblePresenceState | "offline";

export function isPresenceStatus(raw: unknown): raw is PresenceStatus {
	return PRESENCE_STATUSES.some((status) => status === raw);
}

/** Nothing stored, or something unknown, means automatic. */
export function normalizePresenceStatus(raw: unknown): PresenceStatus {
	return isPresenceStatus(raw) ? raw : "online";
}

/** A chosen status always wins; only `online` follows idle detection. */
export function resolvePresenceState(
	status: PresenceStatus,
	activity: RealtimeActivityState,
): PresenceDotState {
	return status === "online" ? activity : status;
}
