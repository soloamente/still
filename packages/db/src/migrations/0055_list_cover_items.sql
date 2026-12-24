ALTER TABLE "list" ADD COLUMN IF NOT EXISTS "cover_item_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;
