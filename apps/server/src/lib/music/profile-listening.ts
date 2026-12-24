import { contentPrivatePayload } from "../content-private";
import {
	fetchDiscordActivityProfileMetadata,
	fetchProfileAccessByHandle,
} from "../discord-activity-metadata-cache";
import { fetchMutualFollowingIds } from "../mutual-follow-cache";
import { getPresenceRedis } from "../presence-redis";
import { fetchPresenceStatus } from "../presence-status";
import {
	PROFILE_PRIVACY_PRESENCE_VISIBILITY_PUBLIC,
	readProfilePresenceVisibilityPref,
} from "../profile-media";
import { type NowListening, readNowListening } from "./music-connections";

/** Same people who can see someone online can see what they play. */
export function canSeeListening(input: {
	viewerId: string | null;
	ownerId: string;
	ownerPreferences: Record<string, unknown> | null | undefined;
	isMutual: boolean;
	isAppearingOffline: boolean;
}): boolean {
	if (!input.viewerId) return false;
	if (input.viewerId === input.ownerId) return true;
	if (input.isAppearingOffline) return false;
	return (
		input.isMutual ||
		readProfilePresenceVisibilityPref(input.ownerPreferences) ===
			PROFILE_PRIVACY_PRESENCE_VISIBILITY_PUBLIC
	);
}

/** Hidden when the status can't be read, so an outage never reveals someone. */
async function isAppearingOffline(userId: string): Promise<boolean> {
	try {
		return (
			(await fetchPresenceStatus(getPresenceRedis(), userId)) === "offline"
		);
	} catch (error) {
		console.error("[music] status read failed, hiding what's playing", error);
		return true;
	}
}

export async function readProfileListening(
	handle: string,
	viewerId: string | null,
): Promise<
	| { ok: true; now: NowListening | null }
	| { ok: false; status: 404; error: string }
	| { ok: false; status: 403; error: ReturnType<typeof contentPrivatePayload> }
> {
	const access = await fetchProfileAccessByHandle(handle);
	if (!access) return { ok: false, status: 404, error: "Not found" };
	const ownerId = access.userId;
	if (access.isPrivate && viewerId !== ownerId) {
		return { ok: false, status: 403, error: contentPrivatePayload("profile") };
	}
	if (!viewerId) return { ok: true, now: null };
	const isOwner = viewerId === ownerId;
	const [metadata, mutualIds, offline] = await Promise.all([
		fetchDiscordActivityProfileMetadata(ownerId),
		isOwner ? ([] as string[]) : fetchMutualFollowingIds(viewerId),
		isOwner ? false : isAppearingOffline(ownerId),
	]);
	const isAllowed = canSeeListening({
		viewerId,
		ownerId,
		ownerPreferences: metadata.preferences,
		isMutual: mutualIds.includes(ownerId),
		isAppearingOffline: offline,
	});
	if (!isAllowed) return { ok: true, now: null };
	return {
		ok: true,
		now: await readNowListening(ownerId, { onlyShared: true }),
	};
}
