import { sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	boolean,
	check,
	index,
	integer,
	pgTable,
	primaryKey,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const ROADMAP_STATUSES = [
	"exploring",
	"planned",
	"in_progress",
	"released",
] as const;
export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];

export const ROADMAP_SUGGESTION_STATUSES = [
	"pending",
	"added",
	"merged",
	"declined",
] as const;
export type RoadmapSuggestionStatus =
	(typeof ROADMAP_SUGGESTION_STATUSES)[number];

/** A feature on the public `/roadmap` page. Drafts stay staff-only. */
export const roadmapItem = pgTable(
	"roadmap_item",
	{
		id: text("id").primaryKey(),
		title: text("title").notNull(),
		summary: text("summary").notNull(),
		details: text("details"),
		area: text("area"),
		status: text("status").$type<RoadmapStatus>().default("planned").notNull(),
		/** Rough period: `2027`, `2027-early`, `2027-mid` or `2027-late`. */
		startPeriod: text("start_period"),
		endPeriod: text("end_period"),
		/** `YYYY-MM`, only for released features. */
		releasedMonth: text("released_month"),
		isPublished: boolean("is_published").default(false).notNull(),
		/** Staff-only. Never leaves the staff routes. */
		staffNote: text("staff_note"),
		sortOrder: integer("sort_order").default(0).notNull(),
		/** Set when this feature was merged into another; old links follow it. */
		mergedIntoId: text("merged_into_id").references(
			(): AnyPgColumn => roadmapItem.id,
			{ onDelete: "set null" },
		),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		check(
			"roadmap_item_status_valid",
			sql`${table.status} IN ('exploring', 'planned', 'in_progress', 'released')`,
		),
		index("roadmap_item_published_idx").on(table.isPublished),
	],
);

/** One vote per person per feature: the primary key enforces it. */
export const roadmapVote = pgTable(
	"roadmap_vote",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		itemId: text("item_id")
			.notNull()
			.references(() => roadmapItem.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.itemId] }),
		index("roadmap_vote_item_idx").on(table.itemId),
	],
);

/** Someone's idea, private until staff add it or merge it. */
export const roadmapSuggestion = pgTable(
	"roadmap_suggestion",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		details: text("details"),
		status: text("status")
			.$type<RoadmapSuggestionStatus>()
			.default("pending")
			.notNull(),
		/** The feature it became, or was merged into. */
		itemId: text("item_id").references(() => roadmapItem.id, {
			onDelete: "set null",
		}),
		/** Optional note sent to the person when it is declined. */
		replyNote: text("reply_note"),
		reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		check(
			"roadmap_suggestion_status_valid",
			sql`${table.status} IN ('pending', 'added', 'merged', 'declined')`,
		),
		index("roadmap_suggestion_status_created_idx").on(
			table.status,
			table.createdAt,
		),
		index("roadmap_suggestion_user_idx").on(table.userId),
	],
);
