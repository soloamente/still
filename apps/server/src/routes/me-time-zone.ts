import { db, profile } from "@still/db";
import { eq } from "drizzle-orm";
import { Elysia, t } from "elysia";

import { context } from "../context";
import { isValidTimeZone } from "../lib/local-day";

/** The browser's IANA zone, so day-based alerts land on the person's own calendar. */
export const meTimeZoneRoute = new Elysia({ prefix: "/api/me", tags: ["me"] })
	.use(context)
	.put(
		"/time-zone",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isValidTimeZone(body.timeZone)) {
				return status(400, "Unknown time zone");
			}
			await db
				.update(profile)
				.set({ timeZone: body.timeZone })
				.where(eq(profile.userId, user.id));
			return { ok: true };
		},
		{ body: t.Object({ timeZone: t.String({ maxLength: 64 }) }) },
	);
