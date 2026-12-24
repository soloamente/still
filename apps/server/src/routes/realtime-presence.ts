import {
	isPatronAppRoomId,
	PRESENCE_STATUSES,
	patronAppRoomId,
} from "@still/realtime";
import { Elysia, t } from "elysia";

import { context } from "../context";
import {
	getListingPresenceSnapshotMerged,
	isListingPresenceRoom,
	type ListingPresenceRedis,
	leaveListingPresence,
	touchListingPresence,
} from "../lib/listing-presence";
import {
	leavePatronAppPresence,
	resolveOnlinePresenceForViewer,
	touchPatronAppPresence,
} from "../lib/patron-presence";
import { normalizeActivityState } from "../lib/presence-activity";
import { getPresenceRedis } from "../lib/presence-redis";
import {
	fetchPresenceStatus,
	savePresenceStatus,
} from "../lib/presence-status";
import { hit } from "../lib/rate-limit";
import { fetchWorkerOccupancy } from "../lib/realtime-occupancy";
import { publishRealtimeEvent } from "../lib/realtime-publish";

/** Title rooms one status change may refresh; a tab has one open. */
const PRESENCE_STATUS_MAX_ROOMS = 4;

/** Upstash (or local dev in-memory shim) for presence ZSET + activity HASH. */
function presenceRedis(): ListingPresenceRedis | null {
	return getPresenceRedis();
}

/** POST/DELETE rooms — listing detail occupancy or app-wide patron heartbeat. */
function isWritablePresenceRoom(roomId: string): boolean {
	return isListingPresenceRoom(roomId) || isPatronAppRoomId(roomId);
}

/** Fan out invalidation when occupancy changes — clients refetch GET snapshot. */
function publishPresenceUpdated(roomId: string): void {
	void publishRealtimeEvent(roomId, { type: "presence.updated" });
}

export const realtimePresenceRoute = new Elysia({
	prefix: "/api/realtime/presence",
	tags: ["realtime"],
})
	.use(context)
	.post(
		"/",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			// ~2.4 heartbeats/min at 25s + active/away flips — 6/min was dropping patrons offline.
			if (!hit(`presence:${user.id}`, { limit: 30, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			if (!isWritablePresenceRoom(body.room)) {
				return status(403, "Invalid room");
			}

			const redis = presenceRedis();
			if (!redis) {
				if (process.env.NODE_ENV === "production") {
					console.error(
						"[presence] UPSTASH_REDIS_REST_URL/TOKEN unset — heartbeats are no-ops",
					);
				}
				return { ok: true };
			}

			const activityState = normalizeActivityState(body.activityState);

			const result = isPatronAppRoomId(body.room)
				? await touchPatronAppPresence(
						redis,
						user.id,
						Date.now(),
						activityState,
					)
				: await touchListingPresence(
						redis,
						body.room,
						user.id,
						Date.now(),
						activityState,
					);
			if (result.changed) publishPresenceUpdated(body.room);

			return { ok: true };
		},
		{
			body: t.Object({
				room: t.String(),
				activityState: t.Optional(
					t.Union([t.Literal("active"), t.Literal("away")]),
				),
			}),
		},
	)
	.put(
		"/status",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`presence-status:${user.id}`, { limit: 20, windowMs: 60_000 }).ok
			) {
				return status(429, "Slow down");
			}
			if (!(body.rooms ?? []).every(isListingPresenceRoom)) {
				return status(403, "Invalid room");
			}

			const saved = await savePresenceStatus(
				presenceRedis(),
				user.id,
				body.status,
			);
			if (!saved) return status(503, "Couldn't save your status. Try again.");

			// Title pages the person has open refresh for everyone else there too.
			for (const room of [patronAppRoomId(), ...(body.rooms ?? [])]) {
				publishPresenceUpdated(room);
			}
			return { status: body.status };
		},
		{
			body: t.Object({
				status: t.Union(PRESENCE_STATUSES.map((value) => t.Literal(value))),
				rooms: t.Optional(
					t.Array(t.String(), { maxItems: PRESENCE_STATUS_MAX_ROOMS }),
				),
			}),
		},
	)
	.delete(
		"/",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isWritablePresenceRoom(body.room)) {
				return status(403, "Invalid room");
			}

			const redis = presenceRedis();
			if (!redis) {
				if (process.env.NODE_ENV === "production") {
					console.error(
						"[presence] UPSTASH_REDIS_REST_URL/TOKEN unset — heartbeats are no-ops",
					);
				}
				return { ok: true };
			}

			const result = isPatronAppRoomId(body.room)
				? await leavePatronAppPresence(redis, user.id)
				: await leaveListingPresence(redis, body.room, user.id);
			if (result.changed) publishPresenceUpdated(body.room);

			return { ok: true };
		},
		{
			body: t.Object({
				room: t.String(),
			}),
		},
	)
	.get(
		"/online",
		async ({ query, user, status }) => {
			if (!user) return status(401, "Sign in");
			// Healthy clients: ~6 SSE-throttled + ~2 poll/min — cap runaway loops.
			if (
				!hit(`presence-online:${user.id}`, {
					limit: 12,
					windowMs: 60_000,
				}).ok
			) {
				return status(429, "Slow down");
			}

			const handles = query.handles
				.split(",")
				.map((handle) => handle.trim())
				.filter(Boolean);

			const workerEntries = await fetchWorkerOccupancy(patronAppRoomId());
			const [presence, viewerStatus] = await Promise.all([
				resolveOnlinePresenceForViewer(
					user.id,
					handles,
					presenceRedis(),
					workerEntries,
				),
				fetchPresenceStatus(presenceRedis(), user.id),
			]);

			return { presence, viewerStatus };
		},
		{
			query: t.Object({
				handles: t.String(),
			}),
		},
	)
	.get(
		"/",
		async ({ query, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isListingPresenceRoom(query.room)) {
				return status(403, "Invalid room");
			}

			const workerEntries = await fetchWorkerOccupancy(query.room);
			return getListingPresenceSnapshotMerged(
				user.id,
				query.room,
				presenceRedis(),
				workerEntries,
			);
		},
		{
			query: t.Object({
				room: t.String(),
			}),
		},
	);
