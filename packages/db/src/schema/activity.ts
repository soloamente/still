import { relations, sql } from "drizzle-orm";
import {
	boolean,
	check,
	index,
	integer,
	jsonb,
	numeric,
	pgTable,
	smallint,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { game } from "./game";
import { movie } from "./movie";
import { tv } from "./tv";
import { contentVisibility } from "./visibility";

/** Where the patron watched the film — aligns with `/home` + `/diary` venue chips (`?venue=`). */
export type LogWatchVenue = "theaters" | "streaming";

/** TV diary granularity — whole series, one season, or a single episode. */
export type TvLogScope = "show" | "season" | "episode";

/** Game diary lifecycle — matches server `GameLogStatus`. */
export type GameLogStatus = "playing" | "finished" | "dropped";

/** Category keys for optional per-dimension diary ratings (Today on Sense). */
export const LOG_CATEGORY_KEYS = [
	"plot",
	"characters",
	"writing",
	"acting",
	"visuals",
	"sound",
	"enjoyment",
] as const;
export type LogCategoryKey = (typeof LOG_CATEGORY_KEYS)[number];

/** Tenths 0–100 per category; omitted keys were skipped by the patron. */
export type LogCategoryRatings = Partial<Record<LogCategoryKey, number>>;

/**
 * A "watch" record — Letterboxd's diary entry. Exactly one of `movieId`, `tvId`,
 * or `gameId` is set (enforced by DB check + partial indexes on watchlist).
 *
 * `rating` stores half-stars as 1..10 (so a 4.5★ = 9). NULL = unrated.
 * `liked` is the heart icon; independent of the score.
 */
export const log = pgTable(
	"log",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		movieId: integer("movie_id").references(() => movie.tmdbId, {
			onDelete: "restrict",
		}),
		tvId: integer("tv_id").references(() => tv.tmdbId, {
			onDelete: "restrict",
		}),
		gameId: integer("game_id").references(() => game.igdbId, {
			onDelete: "restrict",
		}),
		gameStatus: text("game_status").$type<GameLogStatus | null>(),
		gameHours: numeric("game_hours", { precision: 6, scale: 1 }),
		gamePlatform: text("game_platform"),
		watchedAt: timestamp("watched_at").notNull(),
		rating: smallint("rating"), // 1..10 representing half-stars
		liked: boolean("liked").default(false).notNull(),
		rewatch: boolean("rewatch").default(false).notNull(),
		// Optional short note attached to the diary entry itself (separate from a full review).
		note: text("note"),
		containsSpoilers: boolean("contains_spoilers").default(false).notNull(),
		visibility: contentVisibility("visibility").default("public").notNull(),
		/**
		 * In-cinema vs at-home — drives `/diary?venue=` filtering.
		 * `null` = unset (legacy rows and Today instant-log path show in both venue slices).
		 * New Quick Log still defaults to **streaming** when the column is omitted.
		 */
		watchVenue: text("watch_venue")
			.$type<LogWatchVenue | null>()
			.default("streaming"),
		/** Optional structured category scores (tenths 0–100) alongside overall `rating`. */
		categoryRatings: jsonb(
			"category_ratings",
		).$type<LogCategoryRatings | null>(),
		/** TV-only — `show` is default for legacy rows and whole-series logs. */
		logScope: text("log_scope").$type<TvLogScope>().notNull().default("show"),
		seasonNumber: smallint("season_number"),
		episodeNumber: smallint("episode_number"),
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
		check(
			"log_movie_xor_tv",
			sql`(CASE WHEN ${table.movieId} IS NOT NULL THEN 1 ELSE 0 END) + (CASE WHEN ${table.tvId} IS NOT NULL THEN 1 ELSE 0 END) + (CASE WHEN ${table.gameId} IS NOT NULL THEN 1 ELSE 0 END) = 1`,
		),
		uniqueIndex("log_user_game_current_uk")
			.on(table.userId, table.gameId)
			.where(sql`${table.gameId} IS NOT NULL AND ${table.removedAt} IS NULL`),
		index("log_user_watched_idx").on(table.userId, table.watchedAt),
		index("log_movie_idx").on(table.movieId),
		index("log_tv_idx").on(table.tvId),
		index("log_user_movie_idx").on(table.userId, table.movieId),
		index("log_user_tv_idx").on(table.userId, table.tvId),
		// Sanity: half-star ratings must fall in 1..10 if present.
		index("log_rating_idx").on(table.rating),
		index("log_user_venue_idx").on(table.userId, table.watchVenue),
	],
);

/**
 * Long-form review. May be attached to a specific `log` (preferred — links
 * to the rating + watch date) or stand alone.
 */
export const review = pgTable(
	"review",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		movieId: integer("movie_id").references(() => movie.tmdbId, {
			onDelete: "restrict",
		}),
		gameId: integer("game_id").references(() => game.igdbId, {
			onDelete: "restrict",
		}),
		/** Steam recommendation id when review body was imported from Steam. */
		steamRecommendationId: text("steam_recommendation_id"),
		steamSync: boolean("steam_sync").default(false).notNull(),
		logId: text("log_id").references(() => log.id, { onDelete: "set null" }),
		title: text("title"),
		body: text("body").notNull(), // markdown
		/**
		 * Base ISO-639-1 tag (`ja`, `es`) detected from `body` on publish/edit.
		 * NULL when the text was too short or ambiguous to call — readers then
		 * get no translate affordance rather than a confident wrong guess.
		 */
		sourceLanguage: text("source_language"),
		containsSpoilers: boolean("contains_spoilers").default(false).notNull(),
		visibility: contentVisibility("visibility").default("public").notNull(),
		// Denormalized counters to avoid count(*) on every render. Updated by triggers.
		likesCount: integer("likes_count").default(0).notNull(),
		dislikesCount: integer("dislikes_count").default(0).notNull(),
		commentsCount: integer("comments_count").default(0).notNull(),
		rating: smallint("rating"), // mirrors log.rating if linked; saved here for unlinked reviews
		/** TMDb backdrop slide key from `buildScreenshotSlides` — review reader hero. */
		stillSlideKey: text("still_slide_key"),
		/** Optional voice note — public Blob URL when patron attaches audio to a review. */
		audioUrl: text("audio_url"),
		audioDurationMs: integer("audio_duration_ms"),
		audioMimeType: text("audio_mime_type"),
		publishedAt: timestamp("published_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
		removedAt: timestamp("removed_at"),
		removedBy: text("removed_by"),
		removalReason: text("removal_reason"),
	},
	(table) => [
		check(
			"review_movie_and_game_exclusive",
			sql`NOT (${table.movieId} IS NOT NULL AND ${table.gameId} IS NOT NULL)`,
		),
		uniqueIndex("review_steam_recommendation_id_uk")
			.on(table.steamRecommendationId)
			.where(sql`${table.steamRecommendationId} IS NOT NULL`),
		index("review_user_idx").on(table.userId),
		index("review_movie_idx").on(table.movieId),
		index("review_game_idx").on(table.gameId),
		index("review_published_idx").on(table.publishedAt),
		index("review_likes_idx").on(table.likesCount),
		index("review_log_idx").on(table.logId),
	],
);

/**
 * Machine translation of a review body, stored once per target language.
 *
 * Source of truth for translated text — the Redis cache in front of it is only
 * a hot path. Rows are deleted when the review body is edited, and cascade with
 * the review itself. `model` records which engine produced the text so a future
 * provider swap can be told apart from older output.
 */
export const reviewTranslation = pgTable(
	"review_translation",
	{
		id: text("id").primaryKey(),
		reviewId: text("review_id")
			.notNull()
			.references(() => review.id, { onDelete: "cascade" }),
		/** Base ISO-639-1 tag matching `review.sourceLanguage` granularity. */
		targetLanguage: text("target_language").notNull(),
		title: text("title"),
		body: text("body").notNull(),
		model: text("model").notNull(),
		/**
		 * sha256 of what this was translated from (prompt version, model, title,
		 * body). A row is only served when it equals the review's current
		 * fingerprint, so an edit, a title-only change, or a model/prompt change
		 * can never surface stale text. Null on rows from before this column —
		 * they never match and are overwritten on next use.
		 */
		sourceHash: text("source_hash"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(table) => [
		uniqueIndex("review_translation_review_language_uk").on(
			table.reviewId,
			table.targetLanguage,
		),
	],
);

/**
 * One film **or** one TV series per row; partial unique indexes keep `(user, movie)`
 * and `(user, tv)` disjoint. `priority` is 0–100 so users can sort without positions.
 */
export const watchlistItem = pgTable(
	"watchlist_item",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		movieId: integer("movie_id").references(() => movie.tmdbId, {
			onDelete: "restrict",
		}),
		tvId: integer("tv_id").references(() => tv.tmdbId, {
			onDelete: "restrict",
		}),
		addedAt: timestamp("added_at").defaultNow().notNull(),
		// Optional reminder window — let users surface things they'd promised to watch.
		remindAt: timestamp("remind_at"),
		priority: smallint("priority").default(50).notNull(),
		note: text("note"),
		/** Per-title Attuned alert request — job alerts when this OR the global pref is on. */
		streamingAlert: boolean("streaming_alert").default(false).notNull(),
	},
	(table) => [
		check(
			"watchlist_item_movie_xor_tv",
			sql`(${table.movieId} IS NOT NULL AND ${table.tvId} IS NULL) OR (${table.movieId} IS NULL AND ${table.tvId} IS NOT NULL)`,
		),
		uniqueIndex("watchlist_user_movie_uk")
			.on(table.userId, table.movieId)
			.where(sql`${table.movieId} IS NOT NULL`),
		uniqueIndex("watchlist_user_tv_uk")
			.on(table.userId, table.tvId)
			.where(sql`${table.tvId} IS NOT NULL`),
		index("watchlist_user_added_idx").on(table.userId, table.addedAt),
		index("watchlist_movie_idx").on(table.movieId),
		index("watchlist_tv_idx").on(table.tvId),
	],
);

export const logRelations = relations(log, ({ one, many }) => ({
	user: one(user, { fields: [log.userId], references: [user.id] }),
	movie: one(movie, { fields: [log.movieId], references: [movie.tmdbId] }),
	tv: one(tv, { fields: [log.tvId], references: [tv.tmdbId] }),
	game: one(game, { fields: [log.gameId], references: [game.igdbId] }),
	reviews: many(review),
}));

export const reviewRelations = relations(review, ({ one, many }) => ({
	user: one(user, { fields: [review.userId], references: [user.id] }),
	movie: one(movie, { fields: [review.movieId], references: [movie.tmdbId] }),
	game: one(game, { fields: [review.gameId], references: [game.igdbId] }),
	log: one(log, { fields: [review.logId], references: [log.id] }),
	translations: many(reviewTranslation),
}));

export const reviewTranslationRelations = relations(
	reviewTranslation,
	({ one }) => ({
		review: one(review, {
			fields: [reviewTranslation.reviewId],
			references: [review.id],
		}),
	}),
);

export const watchlistItemRelations = relations(watchlistItem, ({ one }) => ({
	user: one(user, { fields: [watchlistItem.userId], references: [user.id] }),
	movie: one(movie, {
		fields: [watchlistItem.movieId],
		references: [movie.tmdbId],
	}),
	tv: one(tv, { fields: [watchlistItem.tvId], references: [tv.tmdbId] }),
}));
