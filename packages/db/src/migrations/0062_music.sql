CREATE TABLE IF NOT EXISTS "album" (
	"mbid" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"artist_mbid" text,
	"artists" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"release_date" text,
	"year" integer,
	"primary_type" text,
	"secondary_types" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cover_url" text,
	"release_mbid" text,
	"genres" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"label" text,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"track_count" integer,
	"duration_ms" integer,
	"listen_count" bigint,
	"detail_synced_at" timestamp,
	"last_synced_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "album_track" (
	"album_mbid" text NOT NULL,
	"disc" smallint NOT NULL,
	"position" smallint NOT NULL,
	"song_mbid" text NOT NULL,
	"title" text NOT NULL,
	"length_ms" integer,
	CONSTRAINT "album_track_album_mbid_disc_position_pk" PRIMARY KEY("album_mbid","disc","position")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "music_connection" (
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"account_name" text,
	"access_token_enc" text,
	"refresh_token_enc" text,
	"expires_at" timestamp,
	"needs_reconnect" boolean DEFAULT false NOT NULL,
	"show_listening" boolean DEFAULT true NOT NULL,
	"connected_at" timestamp DEFAULT now() NOT NULL,
	"last_synced_at" timestamp,
	CONSTRAINT "music_connection_user_id_provider_pk" PRIMARY KEY("user_id","provider")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "music_library_album" (
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"cover_url" text,
	"url" text,
	"play_count" integer,
	"added_at" timestamp,
	"position" integer NOT NULL,
	"album_mbid" text,
	CONSTRAINT "music_library_album_user_id_provider_external_id_pk" PRIMARY KEY("user_id","provider","external_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "music_listen" (
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"position" smallint NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"album_title" text,
	"cover_url" text,
	"url" text,
	"played_at" timestamp,
	"album_mbid" text,
	CONSTRAINT "music_listen_user_id_provider_position_pk" PRIMARY KEY("user_id","provider","position")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "music_log" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"album_mbid" text,
	"song_mbid" text,
	"status" text,
	"format" text,
	"rating" smallint,
	"liked" boolean DEFAULT false NOT NULL,
	"note" text,
	"visibility" "content_visibility" DEFAULT 'public' NOT NULL,
	"listened_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "music_log_album_xor_song" CHECK (("music_log"."album_mbid" IS NULL) <> ("music_log"."song_mbid" IS NULL)),
	CONSTRAINT "music_log_rating_range" CHECK ("music_log"."rating" IS NULL OR "music_log"."rating" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "music_saved" (
	"user_id" text NOT NULL,
	"album_mbid" text NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "music_saved_user_id_album_mbid_pk" PRIMARY KEY("user_id","album_mbid")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "song" (
	"mbid" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"artist_mbid" text,
	"album_mbid" text,
	"length_ms" integer,
	"last_synced_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "album_track" ADD CONSTRAINT "album_track_album_mbid_album_mbid_fk" FOREIGN KEY ("album_mbid") REFERENCES "public"."album"("mbid") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "album_track" ADD CONSTRAINT "album_track_song_mbid_song_mbid_fk" FOREIGN KEY ("song_mbid") REFERENCES "public"."song"("mbid") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_connection" ADD CONSTRAINT "music_connection_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_library_album" ADD CONSTRAINT "music_library_album_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_listen" ADD CONSTRAINT "music_listen_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_log" ADD CONSTRAINT "music_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_log" ADD CONSTRAINT "music_log_album_mbid_album_mbid_fk" FOREIGN KEY ("album_mbid") REFERENCES "public"."album"("mbid") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_log" ADD CONSTRAINT "music_log_song_mbid_song_mbid_fk" FOREIGN KEY ("song_mbid") REFERENCES "public"."song"("mbid") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_saved" ADD CONSTRAINT "music_saved_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "music_saved" ADD CONSTRAINT "music_saved_album_mbid_album_mbid_fk" FOREIGN KEY ("album_mbid") REFERENCES "public"."album"("mbid") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "song" ADD CONSTRAINT "song_album_mbid_album_mbid_fk" FOREIGN KEY ("album_mbid") REFERENCES "public"."album"("mbid") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "album_artist_idx" ON "album" USING btree ("artist_mbid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "album_track_song_idx" ON "album_track" USING btree ("song_mbid");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "music_log_user_album_uk" ON "music_log" USING btree ("user_id","album_mbid") WHERE "music_log"."album_mbid" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "music_log_user_song_uk" ON "music_log" USING btree ("user_id","song_mbid") WHERE "music_log"."song_mbid" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_log_user_listened_idx" ON "music_log" USING btree ("user_id","listened_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_log_album_idx" ON "music_log" USING btree ("album_mbid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_log_song_idx" ON "music_log" USING btree ("song_mbid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "song_album_idx" ON "song" USING btree ("album_mbid");
