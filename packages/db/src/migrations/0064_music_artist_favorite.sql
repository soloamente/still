CREATE TABLE IF NOT EXISTS "music_artist_favorite" (
	"user_id" text NOT NULL,
	"artist_mbid" text NOT NULL,
	"name" text NOT NULL,
	"photo_url" text,
	"alerts_enabled" boolean DEFAULT true NOT NULL,
	"announced" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "music_artist_favorite_user_id_artist_mbid_pk" PRIMARY KEY("user_id","artist_mbid")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_artist_favorite" ADD CONSTRAINT "music_artist_favorite_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_artist_favorite_artist_idx" ON "music_artist_favorite" ("artist_mbid");
