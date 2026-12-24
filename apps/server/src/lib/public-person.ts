import { profile, user } from "@still/db";

import { PROFILE_PREF_BANNER_FRAME } from "./profile-appearance";
import {
	PROFILE_PREF_AVATAR_IS_ANIMATED,
	PROFILE_PREF_BANNER_IS_ANIMATED,
	PROFILE_PREF_PROFILE_PORTRAIT_GRAYSCALE_UNTIL_HOVER,
} from "./profile-media";

/**
 * Columns to select when a response includes another person. Never select the
 * whole `user` or `profile` table there: they hold email, birth date, billing
 * and referral fields.
 */
export const PUBLIC_USER_COLUMNS = {
	id: user.id,
	name: user.name,
	image: user.image,
};

export const PUBLIC_PROFILE_COLUMNS = {
	userId: profile.userId,
	handle: profile.handle,
	displayName: profile.displayName,
};

/** Preferences that change how a profile looks to everyone who opens it. */
const PUBLIC_PREFERENCE_KEYS = [
	PROFILE_PREF_AVATAR_IS_ANIMATED,
	PROFILE_PREF_BANNER_IS_ANIMATED,
	PROFILE_PREF_BANNER_FRAME,
	PROFILE_PREF_PROFILE_PORTRAIT_GRAYSCALE_UNTIL_HOVER,
] as const;

/** Read on your own profile page only, for how posters react to hover. */
const OWNER_PREFERENCE_KEYS = [
	...PUBLIC_PREFERENCE_KEYS,
	"catalogMonochromePeersOnHover",
] as const;

function pickPreferences(
	preferences: Record<string, unknown> | null,
	keys: readonly string[],
): Record<string, unknown> {
	return Object.fromEntries(
		keys
			.filter((key) => preferences?.[key] !== undefined)
			.map((key) => [key, preferences?.[key]]),
	);
}

/**
 * Stored fields shown on a profile page. New `profile` columns stay private
 * until they are added here.
 */
export function publicProfileFields(
	row: typeof profile.$inferSelect,
	{ isOwner }: { isOwner: boolean },
) {
	return {
		handle: row.handle,
		displayName: row.displayName,
		bio: row.bio,
		pronouns: row.pronouns,
		location: row.location,
		website: row.website,
		bannerUrl: row.bannerUrl,
		accentColor: row.accentColor,
		isPrivate: row.isPrivate,
		pinnedQuoteSaveIds: row.pinnedQuoteSaveIds,
		tasteSignature: row.tasteSignature,
		preferences: pickPreferences(
			row.preferences,
			isOwner ? OWNER_PREFERENCE_KEYS : PUBLIC_PREFERENCE_KEYS,
		),
	};
}
