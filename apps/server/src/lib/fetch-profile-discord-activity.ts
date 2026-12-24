/**
 * Resolves viewer-scoped Discord activity for a profile handle.
 * Keeps Discord presence Worker reads and visibility rules out of the Elysia
 * route handler.
 */

import type { CompanionNowWatchingView } from "./companion-now-watching";
import {
	canViewerSeeCompanionWatching,
	formatCompanionProfileActivity,
} from "./companion-profile-activity";
import {
	type ContentPrivatePayload,
	contentPrivatePayload,
} from "./content-private";
import {
	type DiscordActivityDisplay,
	formatDiscordActivity,
} from "./discord-activity";
import { isDiscordActivityEnabled } from "./discord-activity-config";
import { resolveDiscordActivityCoverAccent } from "./discord-activity-cover-palette";
import {
	fetchDiscordActivityProfileMetadata,
	fetchProfileAccessByHandle,
} from "./discord-activity-metadata-cache";
import { canViewerSeeDiscordActivity } from "./discord-activity-visibility";
import { getCachedDiscordPresence } from "./discord-presence-client";
import { fetchMutualFollowingIds } from "./mutual-follow-cache";
import { loadPatronEntitlements } from "./patron-entitlements";
import { patronHasPlanFeature } from "./plan-feature-access";
import { getPresenceRedis } from "./presence-redis";
import { fetchPresenceStatus } from "./presence-status";

export type ProfileDiscordActivityResponse =
	| { visible: false }
	| { visible: true; activity: DiscordActivityDisplay };

export type FetchProfileDiscordActivityResult =
	| { ok: true; body: ProfileDiscordActivityResponse }
	| {
			ok: false;
			status: 404 | 403;
			error: string | ContentPrivatePayload;
	  };

/** Hidden when the status can't be read, so an outage never reveals someone. */
async function isAppearingOffline(userId: string): Promise<boolean> {
	try {
		return (
			(await fetchPresenceStatus(getPresenceRedis(), userId)) === "offline"
		);
	} catch (error) {
		console.error("[presence] status read failed, hiding activity", error);
		return true;
	}
}

/**
 * Returns formatted Discord activity for a profile when the viewer is allowed
 * to see it. Never includes raw Discord snowflakes in the response body.
 */
export async function fetchProfileDiscordActivity(input: {
	handle: string;
	viewerId: string | null;
	/** When set, a live Companion title wins over Discord Listening/Playing/Watching. */
	readCompanionWatching?: (
		userId: string,
	) => Promise<CompanionNowWatchingView | null>;
}): Promise<FetchProfileDiscordActivityResult> {
	const reader = input.readCompanionWatching;
	if (!isDiscordActivityEnabled() && !reader) {
		return { ok: true, body: { visible: false } };
	}

	const access = await fetchProfileAccessByHandle(input.handle.trim());
	if (!access) {
		return { ok: false, status: 404, error: "Not found" };
	}

	const ownerUserId = access.userId;
	const isOwner = input.viewerId === ownerUserId;
	if (access.isPrivate && !isOwner) {
		return {
			ok: false,
			status: 403,
			error: contentPrivatePayload("profile"),
		};
	}

	// Showing what they're watching would give away someone appearing offline.
	if (!isOwner && (await isAppearingOffline(ownerUserId))) {
		return { ok: true, body: { visible: false } };
	}

	const metadata = await fetchDiscordActivityProfileMetadata(ownerUserId);

	let isMutualWithViewer = false;
	if (input.viewerId && input.viewerId !== ownerUserId) {
		const mutualIds = await fetchMutualFollowingIds(input.viewerId);
		isMutualWithViewer = mutualIds.includes(ownerUserId);
	}

	if (reader) {
		const maySeeCompanion = canViewerSeeCompanionWatching({
			viewerId: input.viewerId,
			ownerUserId,
			ownerPreferences: metadata.preferences,
			canViewProfile: true,
			isMutualWithViewer,
		});
		if (maySeeCompanion) {
			const watching = await reader(ownerUserId);
			if (watching) {
				return {
					ok: true,
					body: {
						visible: true,
						activity: formatCompanionProfileActivity(watching),
					},
				};
			}
		}
	}

	if (!isDiscordActivityEnabled()) {
		return { ok: true, body: { visible: false } };
	}

	// Hide activity when the profile owner lacks Attuned+ discord_activity entitlement.
	const ownerEntitlements = await loadPatronEntitlements(ownerUserId);
	if (!patronHasPlanFeature(ownerEntitlements, "discord_activity")) {
		return { ok: true, body: { visible: false } };
	}

	const discordAccountId = metadata.discordAccountId;
	const isDiscordConnected = discordAccountId != null;

	const maySeeActivity = canViewerSeeDiscordActivity({
		viewerId: input.viewerId,
		ownerUserId,
		ownerPreferences: metadata.preferences,
		isDiscordConnected,
		canViewProfile: true,
		isMutualWithViewer,
	});

	if (!maySeeActivity || !discordAccountId) {
		return { ok: true, body: { visible: false } };
	}

	const presence = await getCachedDiscordPresence(discordAccountId);
	const formatted = formatDiscordActivity(presence);
	if (!formatted) {
		return { ok: true, body: { visible: false } };
	}

	const accentColor = await resolveDiscordActivityCoverAccent(
		formatted.imageUrl,
	);
	const activity: DiscordActivityDisplay = {
		...formatted,
		accentColor,
	};

	return { ok: true, body: { visible: true, activity } };
}
