CREATE TABLE IF NOT EXISTS "game" (
	"igdb_id" integer PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"year" integer,
	"summary" text,
	"cover_url" text,
	"release_date" timestamp,
	"popularity" double precision,
	"platforms" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"developer" text,
	"publisher" text,
	"steam_app_id" integer,
	"adults_only" boolean DEFAULT false NOT NULL,
	"detail_payload" jsonb,
	"price_payload" jsonb,
	"last_synced_at" timestamp DEFAULT now() NOT NULL,
	"price_synced_at" timestamp
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_title_idx" ON "game" USING btree ("title");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_popularity_idx" ON "game" USING btree ("popularity");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_release_date_idx" ON "game" USING btree ("release_date");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game_wishlist" (
	"user_id" text NOT NULL,
	"game_id" integer NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "game_wishlist_user_id_game_id_pk" PRIMARY KEY("user_id","game_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "patron_steam_connection" (
	"user_id" text PRIMARY KEY NOT NULL,
	"steam_id" text NOT NULL,
	"connected_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "game_wishlist" ADD CONSTRAINT "game_wishlist_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "game_wishlist" ADD CONSTRAINT "game_wishlist_game_id_game_igdb_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."game"("igdb_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "patron_steam_connection" ADD CONSTRAINT "patron_steam_connection_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "log" ADD COLUMN IF NOT EXISTS "game_id" integer;--> statement-breakpoint
ALTER TABLE "log" ADD COLUMN IF NOT EXISTS "game_status" text;--> statement-breakpoint
ALTER TABLE "log" ADD COLUMN IF NOT EXISTS "game_hours" numeric(6, 1);--> statement-breakpoint
ALTER TABLE "log" ADD COLUMN IF NOT EXISTS "game_platform" text;--> statement-breakpoint
ALTER TABLE "log" DROP CONSTRAINT IF EXISTS "log_movie_xor_tv";--> statement-breakpoint
ALTER TABLE "log" ADD CONSTRAINT "log_movie_xor_tv" CHECK ((
	(CASE WHEN "movie_id" IS NOT NULL THEN 1 ELSE 0 END) +
	(CASE WHEN "tv_id" IS NOT NULL THEN 1 ELSE 0 END) +
	(CASE WHEN "game_id" IS NOT NULL THEN 1 ELSE 0 END)
) = 1);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "log_user_game_current_uk" ON "log" USING btree ("user_id","game_id") WHERE ("game_id" IS NOT NULL AND "removed_at" IS NULL);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "log" ADD CONSTRAINT "log_game_id_game_igdb_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."game"("igdb_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "review" ALTER COLUMN "movie_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN IF NOT EXISTS "game_id" integer;--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN IF NOT EXISTS "steam_recommendation_id" text;--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN IF NOT EXISTS "steam_sync" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_movie_and_game_exclusive" CHECK (NOT ("movie_id" IS NOT NULL AND "game_id" IS NOT NULL));--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "review_steam_recommendation_id_uk" ON "review" USING btree ("steam_recommendation_id") WHERE "steam_recommendation_id" IS NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "review" ADD CONSTRAINT "review_game_id_game_igdb_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."game"("igdb_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "list" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'movies' NOT NULL;--> statement-breakpoint
ALTER TABLE "list" ADD CONSTRAINT "list_kind_check" CHECK ("kind" IN ('movies', 'games'));--> statement-breakpoint
ALTER TABLE "list_item" ADD COLUMN IF NOT EXISTS "game_id" integer;--> statement-breakpoint
ALTER TABLE "list_item" DROP CONSTRAINT IF EXISTS "list_item_movie_xor_tv";--> statement-breakpoint
ALTER TABLE "list_item" ADD CONSTRAINT "list_item_movie_xor_tv" CHECK ((
	(CASE WHEN "movie_id" IS NOT NULL THEN 1 ELSE 0 END) +
	(CASE WHEN "tv_id" IS NOT NULL THEN 1 ELSE 0 END) +
	(CASE WHEN "game_id" IS NOT NULL THEN 1 ELSE 0 END)
) = 1);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "list_item" ADD CONSTRAINT "list_item_game_id_game_igdb_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."game"("igdb_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
