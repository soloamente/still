-- Early-access waitlist from the landing page. Sign-up is invite-only, so staff
-- release invite codes to these rows oldest-first (created_at index).
CREATE TABLE IF NOT EXISTS "waitlist_signup" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"interests" text[] DEFAULT '{}' NOT NULL,
	"source" text NOT NULL,
	"referral_code" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_signup_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "waitlist_signup_created_at_idx" ON "waitlist_signup" USING btree ("created_at");
