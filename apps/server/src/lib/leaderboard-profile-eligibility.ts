import { profile, user } from "@still/db";
import { and, eq, isNotNull, notInArray, or, type SQL } from "drizzle-orm";

/**
 * Whether a profile may appear on Community Film/TV ranks or the Members directory.
 * Private profile (Settings → Public / Private) is the patron opt-out.
 */
export function isEligibleLeaderboardProfile(isPrivate: boolean): boolean {
	return !isPrivate;
}

/**
 * Shared SQL filters for leaderboard profile rows — callers must `innerJoin(user, …)`.
 * Excludes private profiles, handleless accounts, and banned patrons.
 */
export function leaderboardPublicProfileConditions(
	blockedIds: string[],
): SQL[] {
	const conditions: SQL[] = [
		eq(profile.isPrivate, false),
		isNotNull(profile.handle),
		eq(user.banned, false),
	];
	if (blockedIds.length > 0) {
		conditions.push(notInArray(profile.userId, blockedIds));
	}
	return conditions;
}

/**
 * Who may be the author of something on a public Community tab. A private
 * profile hides its reviews and lists too, except from its owner. Callers must
 * join `user` and `profile`.
 */
export function communityAuthorWhere(viewerId: string | null): SQL | undefined {
	return and(
		viewerId
			? or(eq(profile.isPrivate, false), eq(profile.userId, viewerId))
			: eq(profile.isPrivate, false),
		isNotNull(profile.handle),
		eq(user.banned, false),
	);
}

/** Combine profile eligibility fragments for drizzle `and(...)`. */
export function leaderboardPublicProfileWhere(blockedIds: string[]) {
	return and(...leaderboardPublicProfileConditions(blockedIds));
}
