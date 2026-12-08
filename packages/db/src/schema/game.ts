import { relations } from "drizzle-orm";
import {
	boolean,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/** Local mirror of IGDB catalogue rows — `igdbId` is the primary key for FKs. */
export const game = pgTable(
	"game",
	{
		igdbId: integer("igdb_id").primaryKey(),
		title: text("title").notNull(),
		year: integer("year"),
		summary: text("summary"),
		coverUrl: text("cover_url"),
		releaseDate: timestamp("release_date", { withTimezone: false }),
		popularity: doublePrecision("popularity"),
		platforms: jsonb("platforms").$type<string[]>().default([]).notNull(),
		developer: text("developer"),
		publisher: text("publisher"),
		steamAppId: integer("steam_app_id"),
		adultsOnly: boolean("adults_only").default(false).notNull(),
		detailPayload: jsonb("detail_payload").$type<Record<string, unknown>>(),
		pricePayload: jsonb("price_payload").$type<Record<string, unknown>>(),
		lastSyncedAt: timestamp("last_synced_at").defaultNow().notNull(),
		priceSyncedAt: timestamp("price_synced_at", { withTimezone: false }),
	},
	(table) => [
		index("game_title_idx").on(table.title),
		index("game_popularity_idx").on(table.popularity),
		index("game_release_date_idx").on(table.releaseDate),
	],
);

/** Patron saved games — parallel to `watchlist_item` for films/TV. */
export const gameWishlist = pgTable(
	"game_wishlist",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		gameId: integer("game_id")
			.notNull()
			.references(() => game.igdbId, { onDelete: "restrict" }),
		addedAt: timestamp("added_at").defaultNow().notNull(),
	},
	(table) => [primaryKey({ columns: [table.userId, table.gameId] })],
);

/**
 * Optional Steam account link for sync, own-review import, and Steam sign-in.
 * One Steam account links to at most one Sense account (migration 0057).
 */
export const patronSteamConnection = pgTable(
	"patron_steam_connection",
	{
		userId: text("user_id")
			.primaryKey()
			.references(() => user.id, { onDelete: "cascade" }),
		steamId: text("steam_id").notNull(),
		connectedAt: timestamp("connected_at").defaultNow().notNull(),
		/** Last wishlist + library sync from the Steam Web API; null until the first one. */
		lastSyncedAt: timestamp("last_synced_at"),
		/** Counts and privacy flags from that sync (`SteamSyncSummary`). */
		lastSyncSummary: jsonb("last_sync_summary"),
	},
	(table) => [
		uniqueIndex("patron_steam_connection_steam_id_unique").on(table.steamId),
	],
);

/**
 * Steam wishlist app ids a sync has already brought into Sense. A seen app is
 * never re-added, so removing it from the Sense wishlist sticks.
 */
export const patronSteamWishlistSeen = pgTable(
	"patron_steam_wishlist_seen",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		steamAppId: integer("steam_app_id").notNull(),
		seenAt: timestamp("seen_at").defaultNow().notNull(),
	},
	(table) => [primaryKey({ columns: [table.userId, table.steamAppId] })],
);

/** Owned Steam games with playtime, refreshed on each sync. Joined to `game` by `steam_app_id`. */
export const patronSteamLibrary = pgTable(
	"patron_steam_library",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		steamAppId: integer("steam_app_id").notNull(),
		playtimeMinutes: integer("playtime_minutes").notNull().default(0),
		lastPlayedAt: timestamp("last_played_at"),
		syncedAt: timestamp("synced_at").defaultNow().notNull(),
		/** Patron answer to the diary prompt: `imported` or `skipped`; null = not asked yet. */
		diaryDecision: text("diary_decision"),
		/** Suggested status when they answered — a skip is re-asked once it turns `finished`. */
		diaryDecidedStatus: text("diary_decided_status"),
		diaryDecidedAt: timestamp("diary_decided_at"),
	},
	(table) => [primaryKey({ columns: [table.userId, table.steamAppId] })],
);

export const gameRelations = relations(game, () => ({}));

export const gameWishlistRelations = relations(gameWishlist, ({ one }) => ({
	user: one(user, { fields: [gameWishlist.userId], references: [user.id] }),
	game: one(game, { fields: [gameWishlist.gameId], references: [game.igdbId] }),
}));

export const patronSteamConnectionRelations = relations(
	patronSteamConnection,
	({ one }) => ({
		user: one(user, {
			fields: [patronSteamConnection.userId],
			references: [user.id],
		}),
	}),
);
