CREATE TABLE IF NOT EXISTS "music_library_song" (
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"album_title" text,
	"cover_url" text,
	"url" text,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "music_library_song_user_id_provider_external_id_pk" PRIMARY KEY("user_id","provider","external_id")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_library_song" ADD CONSTRAINT "music_library_song_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
