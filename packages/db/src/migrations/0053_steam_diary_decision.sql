ALTER TABLE "patron_steam_library" ADD COLUMN IF NOT EXISTS "diary_decision" text;
--> statement-breakpoint
ALTER TABLE "patron_steam_library" ADD COLUMN IF NOT EXISTS "diary_decided_status" text;
--> statement-breakpoint
ALTER TABLE "patron_steam_library" ADD COLUMN IF NOT EXISTS "diary_decided_at" timestamp;
