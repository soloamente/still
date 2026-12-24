CREATE TABLE IF NOT EXISTS "roadmap_item" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"details" text,
	"area" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"start_period" text,
	"end_period" text,
	"released_month" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"staff_note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"merged_into_id" text REFERENCES "roadmap_item"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_item_status_valid" CHECK ("status" IN ('exploring', 'planned', 'in_progress', 'released'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roadmap_item_published_idx" ON "roadmap_item" ("is_published");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roadmap_vote" (
	"user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"item_id" text NOT NULL REFERENCES "roadmap_item"("id") ON DELETE CASCADE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_vote_user_id_item_id_pk" PRIMARY KEY ("user_id", "item_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roadmap_vote_item_idx" ON "roadmap_vote" ("item_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roadmap_suggestion" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"title" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"item_id" text REFERENCES "roadmap_item"("id") ON DELETE SET NULL,
	"reply_note" text,
	"reviewed_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_suggestion_status_valid" CHECK ("status" IN ('pending', 'added', 'merged', 'declined'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roadmap_suggestion_status_created_idx" ON "roadmap_suggestion" ("status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roadmap_suggestion_user_idx" ON "roadmap_suggestion" ("user_id");
