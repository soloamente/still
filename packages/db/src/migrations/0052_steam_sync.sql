ALTER TABLE "patron_steam_connection" ADD COLUMN IF NOT EXISTS "last_synced_at" timestamp;
--> statement-breakpoint
ALTER TABLE "patron_steam_connection" ADD COLUMN IF NOT EXISTS "last_sync_summary" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "patron_steam_wishlist_seen" (
	"user_id" text NOT NULL,
	"steam_app_id" integer NOT NULL,
	"seen_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "patron_steam_wishlist_seen_user_id_steam_app_id_pk" PRIMARY KEY("user_id","steam_app_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "patron_steam_library" (
	"user_id" text NOT NULL,
	"steam_app_id" integer NOT NULL,
	"playtime_minutes" integer DEFAULT 0 NOT NULL,
	"last_played_at" timestamp,
	"synced_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "patron_steam_library_user_id_steam_app_id_pk" PRIMARY KEY("user_id","steam_app_id")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "patron_steam_wishlist_seen" ADD CONSTRAINT "patron_steam_wishlist_seen_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "patron_steam_library" ADD CONSTRAINT "patron_steam_library_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
