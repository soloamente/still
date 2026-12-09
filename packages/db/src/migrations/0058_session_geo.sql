ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "geo_city" text;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "geo_country" text;
