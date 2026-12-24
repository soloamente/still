import { db, profile } from "@still/db";
import { eq } from "drizzle-orm";

import { canSeeAdultContent } from "./adult-content-policy";
import { profileBirthDateToIso } from "./profile-birth-date";
import { traceTiming } from "./trace-timing";

/** Whether this person may find adult titles: signed in, 18 or older, setting on. */
export async function getShowAdultContentForUser(
	userId: string | null | undefined,
): Promise<boolean> {
	if (!userId) return false;
	try {
		const [row] = await traceTiming("db", "getShowAdultContentForUser", () =>
			db
				.select({
					preferences: profile.preferences,
					birthDate: profile.birthDate,
				})
				.from(profile)
				.where(eq(profile.userId, userId))
				.limit(1),
		);
		return canSeeAdultContent(
			(row?.preferences as Record<string, unknown>) ?? null,
			profileBirthDateToIso(row?.birthDate),
		);
	} catch (err) {
		console.error("[adult-content-policy] prefs unavailable, default off", err);
		return false;
	}
}
