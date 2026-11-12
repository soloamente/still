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

/** Optional Steam account link for sync and own-review import. */
export const patronSteamConnection = pgTable("patron_steam_connection", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	steamId: text("steam_id").notNull(),
	connectedAt: timestamp("connected_at").defaultNow().notNull(),
});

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
