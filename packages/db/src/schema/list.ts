import { relations, sql } from "drizzle-orm";
import {
	boolean,
	check,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { game } from "./game";
import { movie } from "./movie";
import { tv } from "./tv";

/** Auto-managed list kinds — one row per user per kind (partial unique index). */
export const LIST_SYSTEM_KIND_FAVORITES = "favorites" as const;
export type ListSystemKind = typeof LIST_SYSTEM_KIND_FAVORITES;

/** Patron list catalogue slice — films/TV today, games when enabled. */
export type ListKind = "movies" | "games";

/**
 * User-curated film/TV lists. `isRanked` toggles whether `position` matters
 * for display; `coverMovieIds` / `coverTvIds` snapshot poster ids for lobby
 * strips; `movieItemsCount` / `tvItemsCount` power split picker meta lines.
 * `coverMovieId` / `coverTvId` pin one list item poster as the hero tile when set.
 */
export const list = pgTable(
	"list",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		kind: text("kind").$type<ListKind>().notNull().default("movies"),
		slug: text("slug"),
		description: text("description"),
		isRanked: boolean("is_ranked").default(false).notNull(),
		isPublic: boolean("is_public").default(true).notNull(),
		isCollaborative: boolean("is_collaborative").default(false).notNull(),
		/** `favorites` = synced from `log.liked`; null = patron-created list. */
		systemKind: text("system_kind").$type<ListSystemKind | null>(),
		coverMovieIds: jsonb("cover_movie_ids")
			.$type<number[]>()
			.default([])
			.notNull(),
		/** TMDb tv ids for cover strip — parallel to `coverMovieIds`. */
		coverTvIds: jsonb("cover_tv_ids").$type<number[]>().default([]).notNull(),
		/** Owner-picked `list_item` ids (max 4, in order) for the card poster rail. */
		coverItemIds: jsonb("cover_item_ids")
			.$type<string[]>()
			.default([])
			.notNull(),
		coverMovieId: integer("cover_movie_id"),
		coverTvId: integer("cover_tv_id"),
		coverImageUrl: text("cover_image_url"),
		/** Premium title art (`list-wordmarks/…` storage key) shown instead of the text title. */
		wordmarkImageUrl: text("wordmark_image_url"),
		tags: jsonb("tags").$type<string[]>().default([]).notNull(),
		likesCount: integer("likes_count").default(0).notNull(),
		commentsCount: integer("comments_count").default(0).notNull(),
		itemsCount: integer("items_count").default(0).notNull(),
		movieItemsCount: integer("movie_items_count").default(0).notNull(),
		tvItemsCount: integer("tv_items_count").default(0).notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
		removedAt: timestamp("removed_at"),
		removedBy: text("removed_by"),
		removalReason: text("removal_reason"),
	},
	(table) => [
		check("list_kind_check", sql`${table.kind} IN ('movies', 'games')`),
		index("list_user_idx").on(table.userId),
		index("list_user_public_idx").on(table.userId, table.isPublic),
		index("list_public_updated_idx").on(table.isPublic, table.updatedAt),
		index("list_likes_idx").on(table.likesCount),
		uniqueIndex("list_user_favorites_uk")
			.on(table.userId)
			.where(sql`${table.systemKind} = 'favorites'`),
	],
);

/** List membership — movie, TV, or game (exactly one), ordered by `position` / `addedAt`. */
export const listItem = pgTable(
	"list_item",
	{
		id: text("id").primaryKey(),
		listId: text("list_id")
			.notNull()
			.references(() => list.id, { onDelete: "cascade" }),
		movieId: integer("movie_id").references(() => movie.tmdbId, {
			onDelete: "restrict",
		}),
		tvId: integer("tv_id").references(() => tv.tmdbId, {
			onDelete: "restrict",
		}),
		gameId: integer("game_id").references(() => game.igdbId, {
			onDelete: "restrict",
		}),
		position: integer("position").default(0).notNull(),
		note: text("note"),
		addedById: text("added_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		addedAt: timestamp("added_at").defaultNow().notNull(),
	},
	(table) => [
		check(
			"list_item_movie_xor_tv",
			sql`(CASE WHEN ${table.movieId} IS NOT NULL THEN 1 ELSE 0 END) + (CASE WHEN ${table.tvId} IS NOT NULL THEN 1 ELSE 0 END) + (CASE WHEN ${table.gameId} IS NOT NULL THEN 1 ELSE 0 END) = 1`,
		),
		uniqueIndex("list_item_list_movie_uk")
			.on(table.listId, table.movieId)
			.where(sql`${table.movieId} IS NOT NULL`),
		uniqueIndex("list_item_list_tv_uk")
			.on(table.listId, table.tvId)
			.where(sql`${table.tvId} IS NOT NULL`),
		index("list_item_position_idx").on(table.listId, table.position),
		index("list_item_movie_idx").on(table.movieId),
		index("list_item_tv_idx").on(table.tvId),
	],
);

/** Patrons invited to edit a list (SN.15) — owner is `list.userId`, not stored here. */
export const listCollaborator = pgTable(
	"list_collaborator",
	{
		listId: text("list_id")
			.notNull()
			.references(() => list.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		invitedById: text("invited_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		index("list_collaborator_user_idx").on(table.userId),
		uniqueIndex("list_collaborator_list_user_uk").on(
			table.listId,
			table.userId,
		),
	],
);

export const listRelations = relations(list, ({ one, many }) => ({
	user: one(user, { fields: [list.userId], references: [user.id] }),
	items: many(listItem),
	collaborators: many(listCollaborator),
}));

export const listCollaboratorRelations = relations(
	listCollaborator,
	({ one }) => ({
		list: one(list, {
			fields: [listCollaborator.listId],
			references: [list.id],
		}),
		user: one(user, {
			fields: [listCollaborator.userId],
			references: [user.id],
		}),
	}),
);

export const listItemRelations = relations(listItem, ({ one }) => ({
	list: one(list, { fields: [listItem.listId], references: [list.id] }),
	movie: one(movie, {
		fields: [listItem.movieId],
		references: [movie.tmdbId],
	}),
	tv: one(tv, { fields: [listItem.tvId], references: [tv.tmdbId] }),
	game: one(game, { fields: [listItem.gameId], references: [game.igdbId] }),
	addedBy: one(user, { fields: [listItem.addedById], references: [user.id] }),
}));
