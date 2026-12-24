-- Private lists become free; inviting collaborators stays on Immersed under its own key.
-- Names and descriptions come from plan-catalogue.ts (`bun run plans:update`), not from here.
INSERT INTO "plan_feature" ("id", "key", "name", "description", "build_status", "sort_order")
SELECT 'list_collaboration', 'list_collaboration', 'List collaboration', 'Invite people to edit a list with you. They can see it even while it''s private.', 'exists', "sort_order"
FROM "plan_feature" WHERE "key" = 'private_lists'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "plan_feature_tier" ("feature_id", "tier_id")
SELECT f."id", t."id" FROM "plan_feature" f CROSS JOIN "plan_tier" t
WHERE (f."key" = 'list_collaboration' AND t."id" IN ('immersed', 'devoted')) OR f."key" = 'private_lists'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "plan_feature_grant" ("user_id", "feature_key", "granted_by", "granted_at")
SELECT "user_id", 'list_collaboration', "granted_by", "granted_at"
FROM "plan_feature_grant" WHERE "feature_key" = 'private_lists'
ON CONFLICT DO NOTHING;
