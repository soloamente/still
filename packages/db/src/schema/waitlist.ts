import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Early-access waitlist from the marketing landing page. Sign-up is invite-only:
 * staff later issue invite codes to these rows (oldest first).
 */
export const waitlistSignup = pgTable(
	"waitlist_signup",
	{
		id: text("id").primaryKey(),
		/** Stored lowercased + trimmed — one row per inbox. */
		email: text("email").notNull().unique(),
		/** Optional interests picked on the landing page (movies · tv · games · music · anime). */
		interests: text("interests").array().notNull().default([]),
		/** Landing form that captured it: hero · mid · closing. */
		source: text("source").notNull(),
		/** `still:referral:v1` cookie at join time, if the visitor came via `?ref=`. */
		referralCode: text("referral_code"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [index("waitlist_signup_created_at_idx").on(table.createdAt)],
);
