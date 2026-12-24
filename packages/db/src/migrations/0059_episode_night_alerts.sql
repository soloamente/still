CREATE TABLE IF NOT EXISTS "tv_episode_air" (
	"tv_id" integer NOT NULL REFERENCES "tv"("tmdb_id") ON DELETE CASCADE,
	"season_number" smallint NOT NULL,
	"episode_number" smallint NOT NULL,
	"air_date" date NOT NULL,
	CONSTRAINT "tv_episode_air_episode_unique" UNIQUE ("tv_id", "season_number", "episode_number")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tv_episode_air_date_idx" ON "tv_episode_air" ("air_date");--> statement-breakpoint
ALTER TABLE "tv" ADD COLUMN IF NOT EXISTS "episode_air_checked_at" timestamp;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN IF NOT EXISTS "dedupe_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notification_user_dedupe_unique" ON "notification" ("user_id", "dedupe_key");--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "time_zone" text;
