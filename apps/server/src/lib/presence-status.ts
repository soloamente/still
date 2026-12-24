import { normalizePresenceStatus, type PresenceStatus } from "@still/realtime";

import type { ListingPresenceRedis } from "./listing-presence";

/**
 * Redis HASH, userId → chosen status, with no expiry: a choice lasts until it is
 * changed. It stays out of `profile.preferences` on purpose. Many endpoints send
 * whole profile rows, which would tell people who is appearing offline.
 */
export const PRESENCE_STATUS_HASH_KEY = "sense:presence:status";

export type PresenceStatusMap = ReadonlyMap<string, PresenceStatus>;

/** Chosen statuses for these people. Anyone missing from the map is `online` (automatic). */
export async function fetchPresenceStatuses(
	redis: ListingPresenceRedis | null,
	userIds: readonly string[],
): Promise<PresenceStatusMap> {
	const unique = [...new Set(userIds)];
	if (!redis?.hmget || unique.length === 0) return new Map();
	const stored = await redis.hmget(PRESENCE_STATUS_HASH_KEY, ...unique);
	return new Map(
		Object.entries(stored ?? {}).map(([userId, raw]) => [
			userId,
			normalizePresenceStatus(raw),
		]),
	);
}

export async function fetchPresenceStatus(
	redis: ListingPresenceRedis | null,
	userId: string,
): Promise<PresenceStatus> {
	const statuses = await fetchPresenceStatuses(redis, [userId]);
	return statuses.get(userId) ?? "online";
}

/** Save a chosen status. Returns false when there is nowhere to keep it. */
export async function savePresenceStatus(
	redis: ListingPresenceRedis | null,
	userId: string,
	status: PresenceStatus,
): Promise<boolean> {
	if (!redis?.hset || !redis.hdel) return false;
	if (status === "online") {
		await redis.hdel(PRESENCE_STATUS_HASH_KEY, userId);
	} else {
		await redis.hset(PRESENCE_STATUS_HASH_KEY, { [userId]: status });
	}
	return true;
}

/** Room occupants without the people appearing offline. The viewer keeps their own row. */
export function pickShownOccupants(
	viewerId: string,
	occupantIds: readonly string[],
	statuses: PresenceStatusMap,
): string[] {
	return occupantIds.filter(
		(id) => id === viewerId || statuses.get(id) !== "offline",
	);
}
