import { db, profile } from "@still/db";
import {
	type PresenceDotState,
	type PresenceStatus,
	patronAppRoomId,
	resolvePresenceState,
} from "@still/realtime";
import { and, eq, isNotNull } from "drizzle-orm";
import {
	activeListingPresenceUserIds,
	type ListingPresenceRedis,
	leaveListingPresence,
	touchListingPresence,
} from "./listing-presence";
import { fetchMutualFollowingIds } from "./mutual-follow-cache";
import {
	type PatronActivityState,
	readActivityStatesForUserIds,
} from "./presence-activity";
import { fetchPublicPresenceProfilesByHandles } from "./presence-profile-metadata-cache";
import {
	fetchPresenceStatuses,
	type PresenceStatusMap,
} from "./presence-status";
import {
	PROFILE_PRIVACY_PRESENCE_VISIBILITY_PUBLIC,
	readProfilePresenceVisibilityPref,
} from "./profile-media";

/** Worker DO occupancy row — shared shape with realtime-occupancy.ts. */
export type PatronOnlineOccupancyEntry = {
	userId: string;
	activityState: PatronActivityState;
};

/** Max handles per batch online-status lookup. */
export const PATRON_ONLINE_HANDLE_BATCH_LIMIT = 64;

export { patronAppRoomId };

type PatronPresenceRow = {
	userId: string;
	handle: string | null;
	preferences: Record<string, unknown> | null | undefined;
	isMutualWithViewer: boolean;
};

export type VisiblePatronPresence = {
	handle: string;
	/** `offline` is only ever sent to the person appearing offline. */
	state: PresenceDotState;
};

/**
 * Patrons the viewer may see as online — respects presence visibility prefs,
 * leaves out the viewer and anyone appearing offline, and attaches the chosen
 * status, or the active/away state when it is automatic.
 */
export function pickVisiblePresenceForViewer(
	viewerId: string,
	rows: PatronPresenceRow[],
	activeUserIds: ReadonlySet<string>,
	activityByUserId: ReadonlyMap<string, PatronActivityState> = new Map(),
	statusByUserId: PresenceStatusMap = new Map(),
): VisiblePatronPresence[] {
	const presence: VisiblePatronPresence[] = [];

	for (const row of rows) {
		if (row.userId === viewerId) continue;
		if (!activeUserIds.has(row.userId)) continue;

		const handle = row.handle?.trim();
		if (!handle) continue;

		const presenceVisibility = readProfilePresenceVisibilityPref(
			row.preferences,
		);
		const visibleToViewer =
			presenceVisibility === PROFILE_PRIVACY_PRESENCE_VISIBILITY_PUBLIC ||
			row.isMutualWithViewer;
		if (!visibleToViewer) continue;

		const state = resolvePresenceState(
			statusByUserId.get(row.userId) ?? "online",
			activityByUserId.get(row.userId) ?? "active",
		);
		if (state === "offline") continue;

		presence.push({ handle: handle.toLowerCase(), state });
	}

	return presence;
}

/** Append the viewer's own online row when they are active in the room. */
export function appendViewerSelfPresence(input: {
	viewerId: string;
	viewerHandle: string | null | undefined;
	viewerStatus?: PresenceStatus;
	requestedHandles: readonly string[];
	activeUserIds: ReadonlySet<string>;
	activityByUserId: ReadonlyMap<string, PatronActivityState>;
	presence: VisiblePatronPresence[];
}): VisiblePatronPresence[] {
	const handle = input.viewerHandle?.trim().toLowerCase();
	if (!handle) return input.presence;
	if (!input.activeUserIds.has(input.viewerId)) return input.presence;
	if (input.presence.some((row) => row.handle === handle)) {
		return input.presence;
	}
	// Include self whenever the viewer is active and asked for a batch lookup
	// (their handle may be registered separately from portrait handles).
	return [
		...input.presence,
		{
			handle,
			state: resolvePresenceState(
				input.viewerStatus ?? "online",
				input.activityByUserId.get(input.viewerId) ?? "active",
			),
		},
	];
}

/**
 * Union batch online rows — worker (primary) wins on duplicate handles; Redis
 * fills patrons on SSE transport when the DO occupancy list is empty or partial.
 */
export function mergeVisiblePatronPresence(
	primary: VisiblePatronPresence[],
	secondary: VisiblePatronPresence[],
): VisiblePatronPresence[] {
	const byHandle = new Map<string, VisiblePatronPresence>();
	for (const row of secondary) byHandle.set(row.handle, row);
	for (const row of primary) byHandle.set(row.handle, row);
	return [...byHandle.values()];
}

/** Resolve viewer handle for self presence — not gated by isPrivate. */
async function fetchViewerHandleByUserId(
	viewerId: string,
): Promise<string | null> {
	const rows = await db
		.select({ handle: profile.handle })
		.from(profile)
		.where(and(eq(profile.userId, viewerId), isNotNull(profile.handle)))
		.limit(1);
	return rows[0]?.handle?.trim().toLowerCase() ?? null;
}

async function resolveViewerSelfPresenceAppend(input: {
	viewerId: string;
	requestedHandles: readonly string[];
	activeUserIds: ReadonlySet<string>;
	activityByUserId: ReadonlyMap<string, PatronActivityState>;
	presence: VisiblePatronPresence[];
	viewerHandleFromRows: string | null | undefined;
	viewerStatus: PresenceStatus | undefined;
}): Promise<VisiblePatronPresence[]> {
	const viewerHandle =
		input.viewerHandleFromRows?.trim().toLowerCase() ??
		(await fetchViewerHandleByUserId(input.viewerId));

	return appendViewerSelfPresence({
		viewerId: input.viewerId,
		viewerHandle,
		viewerStatus: input.viewerStatus,
		requestedHandles: input.requestedHandles,
		activeUserIds: input.activeUserIds,
		activityByUserId: input.activityByUserId,
		presence: input.presence,
	});
}

/**
 * Handles the viewer may see as online now — respects presence visibility prefs
 * and excludes the viewer's own handle.
 */
export function pickVisibleOnlineHandles(
	viewerId: string,
	rows: PatronPresenceRow[],
	activeUserIds: ReadonlySet<string>,
): string[] {
	return pickVisiblePresenceForViewer(viewerId, rows, activeUserIds).map(
		(row) => row.handle,
	);
}

/** Normalize and cap client-supplied handle batches. */
export function normalizePatronOnlineHandleBatch(handles: string[]): string[] {
	const seen = new Set<string>();
	const normalized: string[] = [];

	for (const raw of handles) {
		const handle = raw.trim().toLowerCase();
		if (!handle || seen.has(handle)) continue;
		seen.add(handle);
		normalized.push(handle);
		if (normalized.length >= PATRON_ONLINE_HANDLE_BATCH_LIMIT) break;
	}

	return normalized;
}

/** Heartbeat for signed-in app activity (any `(app)` route). */
export async function touchPatronAppPresence(
	redis: ListingPresenceRedis,
	userId: string,
	nowMs: number = Date.now(),
	activityState: PatronActivityState = "active",
) {
	return touchListingPresence(
		redis,
		patronAppRoomId(),
		userId,
		nowMs,
		activityState,
	);
}

/** Remove patron from the global online set on tab close. */
export async function leavePatronAppPresence(
	redis: ListingPresenceRedis,
	userId: string,
	nowMs: number = Date.now(),
) {
	return leaveListingPresence(redis, patronAppRoomId(), userId, nowMs);
}

/**
 * Batch resolve which requested handles are online for the viewer with state.
 */
export async function resolveVisiblePresenceForViewer(
	viewerId: string,
	requestedHandles: string[],
	redis: ListingPresenceRedis | null,
	nowMs: number = Date.now(),
): Promise<VisiblePatronPresence[]> {
	const handles = normalizePatronOnlineHandleBatch(requestedHandles);
	if (handles.length === 0 || !redis) return [];

	const activeUserIds = new Set(
		await activeListingPresenceUserIds(redis, patronAppRoomId(), nowMs),
	);
	if (activeUserIds.size === 0) return [];

	const rows = await fetchPublicPresenceProfilesByHandles(handles);

	const candidateIds = rows
		.map((row) => row.userId)
		.filter((id) => activeUserIds.has(id));

	const mutualAll = await fetchMutualFollowingIds(viewerId);
	const mutualIds = new Set(
		candidateIds.filter((id) => mutualAll.includes(id)),
	);

	const activityUserIds = [
		...new Set([
			...candidateIds,
			...(activeUserIds.has(viewerId) ? [viewerId] : []),
		]),
	];

	const activityByUserId =
		typeof redis.hget === "function" && activityUserIds.length > 0
			? await readActivityStatesForUserIds(
					{ hget: redis.hget },
					activityUserIds,
				)
			: new Map<string, PatronActivityState>();
	const statusByUserId = await fetchPresenceStatuses(redis, activityUserIds);

	const presence = pickVisiblePresenceForViewer(
		viewerId,
		rows.map((row) => ({
			...row,
			isMutualWithViewer: mutualIds.has(row.userId),
		})),
		activeUserIds,
		activityByUserId,
		statusByUserId,
	);

	const viewerHandleFromRows =
		rows.find((row) => row.userId === viewerId)?.handle ?? null;

	return resolveViewerSelfPresenceAppend({
		viewerId,
		requestedHandles: handles,
		activeUserIds,
		activityByUserId,
		presence,
		viewerHandleFromRows,
		viewerStatus: statusByUserId.get(viewerId),
	});
}

/**
 * Resolve visible presence using DO occupancy entries instead of Upstash ZSET.
 * Same DB joins as resolveVisiblePresenceForViewer, but activeUserIds come from DO.
 */
export async function resolveVisiblePresenceFromOccupancy(
	viewerId: string,
	requestedHandles: string[],
	entries: { userId: string; activityState: PatronActivityState }[],
	redis: ListingPresenceRedis | null = null,
): Promise<VisiblePatronPresence[]> {
	const handles = normalizePatronOnlineHandleBatch(requestedHandles);
	if (handles.length === 0 || entries.length === 0) return [];

	const activeUserIds = new Set(entries.map((e) => e.userId));
	const activityByUserId = new Map(
		entries.map((e) => [e.userId, e.activityState] as const),
	);

	const rows = await fetchPublicPresenceProfilesByHandles(handles);

	const candidateIds = rows
		.map((row) => row.userId)
		.filter((id) => activeUserIds.has(id));

	const mutualAll = await fetchMutualFollowingIds(viewerId);
	const mutualIds = new Set(
		candidateIds.filter((id) => mutualAll.includes(id)),
	);

	const statusByUserId = await fetchPresenceStatuses(redis, [
		...candidateIds,
		viewerId,
	]);

	const presence = pickVisiblePresenceForViewer(
		viewerId,
		rows.map((row) => ({
			...row,
			isMutualWithViewer: mutualIds.has(row.userId),
		})),
		activeUserIds,
		activityByUserId,
		statusByUserId,
	);

	const viewerHandleFromRows =
		rows.find((row) => row.userId === viewerId)?.handle ?? null;

	return resolveViewerSelfPresenceAppend({
		viewerId,
		requestedHandles: handles,
		activeUserIds,
		activityByUserId,
		presence,
		viewerHandleFromRows,
		viewerStatus: statusByUserId.get(viewerId),
	});
}

/**
 * Batch resolve which requested handles are online now for the viewer.
 * Returns lowercase handles the viewer is allowed to see as online.
 */
export async function resolveVisibleOnlineHandlesForViewer(
	viewerId: string,
	requestedHandles: string[],
	redis: ListingPresenceRedis | null,
	nowMs: number = Date.now(),
): Promise<string[]> {
	const presence = await resolveVisiblePresenceForViewer(
		viewerId,
		requestedHandles,
		redis,
		nowMs,
	);
	return presence.map((row) => row.handle);
}

/**
 * `/online` resolver — merges Worker DO occupancy with Upstash when both exist.
 * SSE clients heartbeat Redis; WS clients heartbeat the DO. An empty DO array must
 * not skip Redis (production self-dot regression when only Redis has the viewer).
 */
export async function resolveOnlinePresenceForViewer(
	viewerId: string,
	requestedHandles: string[],
	redis: ListingPresenceRedis | null,
	workerEntries: PatronOnlineOccupancyEntry[] | null,
	nowMs: number = Date.now(),
): Promise<VisiblePatronPresence[]> {
	const handles = normalizePatronOnlineHandleBatch(requestedHandles);
	if (handles.length === 0) return [];

	const fromRedis = await resolveVisiblePresenceForViewer(
		viewerId,
		requestedHandles,
		redis,
		nowMs,
	);

	const merged =
		workerEntries && workerEntries.length > 0
			? mergeVisiblePatronPresence(
					await resolveVisiblePresenceFromOccupancy(
						viewerId,
						requestedHandles,
						workerEntries,
						redis,
					),
					fromRedis,
				)
			: fromRedis;

	// Union Redis ZSET + Worker DO occupancy so self-view survives split transport.
	const redisActiveIds =
		redis != null
			? await activeListingPresenceUserIds(redis, patronAppRoomId(), nowMs)
			: [];
	const unionActiveUserIds = new Set([
		...redisActiveIds,
		...(workerEntries ?? []).map((entry) => entry.userId),
	]);

	const activityByUserId = new Map<string, PatronActivityState>();
	if (
		redis &&
		typeof redis.hget === "function" &&
		unionActiveUserIds.size > 0
	) {
		const redisActivity = await readActivityStatesForUserIds(
			{ hget: redis.hget },
			[...unionActiveUserIds],
		);
		for (const [userId, state] of redisActivity) {
			activityByUserId.set(userId, state);
		}
	}
	for (const entry of workerEntries ?? []) {
		activityByUserId.set(entry.userId, entry.activityState);
	}

	const viewerStatuses = await fetchPresenceStatuses(redis, [viewerId]);

	return resolveViewerSelfPresenceAppend({
		viewerId,
		requestedHandles: handles,
		activeUserIds: unionActiveUserIds,
		activityByUserId,
		presence: merged,
		viewerHandleFromRows: null,
		viewerStatus: viewerStatuses.get(viewerId),
	});
}
