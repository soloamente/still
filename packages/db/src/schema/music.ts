import { sql } from "drizzle-orm";
import {
	bigint,
	boolean,
	check,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { contentVisibility } from "./visibility";

export type MusicArtistCredit = {
	mbid: string;
	name: string;
	/** Text between this name and the next one, e.g. " & ". */
	join: string;
};

export type MusicLogStatus = "rotation" | "listened" | "shelved";
export type MusicLogFormat = "streaming" | "vinyl" | "cd" | "cassette" | "live";
export type MusicProvider =
	| "spotify"
	| "apple"
	| "lastfm"
	| "listenbrainz"
	| "cider";

/** One album, whatever the pressing: keyed by MusicBrainz release group id. */
export const album = pgTable(
	"album",
	{
		mbid: text("mbid").primaryKey(),
		title: text("title").notNull(),
		artistName: text("artist_name").notNull(),
		artistMbid: text("artist_mbid"),
		artists: jsonb("artists")
			.$type<MusicArtistCredit[]>()
			.default([])
			.notNull(),
		/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: older albums rarely have a full date. */
		releaseDate: text("release_date"),
		year: integer("year"),
		primaryType: text("primary_type"),
		secondaryTypes: jsonb("secondary_types")
			.$type<string[]>()
			.default([])
			.notNull(),
		coverUrl: text("cover_url"),
		/** Pressing the cover and track list come from. */
		releaseMbid: text("release_mbid"),
		genres: jsonb("genres").$type<string[]>().default([]).notNull(),
		label: text("label"),
		/** Pages for this album on streaming services, as listed by MusicBrainz. */
		links: jsonb("links").$type<string[]>().default([]).notNull(),
		trackCount: integer("track_count"),
		durationMs: integer("duration_ms"),
		listenCount: bigint("listen_count", { mode: "number" }),
		/** Set once the track list is stored; null means only the basics are known. */
		detailSyncedAt: timestamp("detail_synced_at"),
		lastSyncedAt: timestamp("last_synced_at").defaultNow().notNull(),
	},
	(table) => [index("album_artist_idx").on(table.artistMbid)],
);

/** One recording, keyed by MusicBrainz recording id. */
export const song = pgTable(
	"song",
	{
		mbid: text("mbid").primaryKey(),
		title: text("title").notNull(),
		artistName: text("artist_name").notNull(),
		artistMbid: text("artist_mbid"),
		/** The album this song is shown with. It can be on others, see `album_track`. */
		albumMbid: text("album_mbid").references(() => album.mbid, {
			onDelete: "set null",
		}),
		lengthMs: integer("length_ms"),
		lastSyncedAt: timestamp("last_synced_at").defaultNow().notNull(),
	},
	(table) => [index("song_album_idx").on(table.albumMbid)],
);

export const albumTrack = pgTable(
	"album_track",
	{
		albumMbid: text("album_mbid")
			.notNull()
			.references(() => album.mbid, { onDelete: "cascade" }),
		disc: smallint("disc").notNull(),
		position: smallint("position").notNull(),
		songMbid: text("song_mbid")
			.notNull()
			.references(() => song.mbid, { onDelete: "restrict" }),
		title: text("title").notNull(),
		lengthMs: integer("length_ms"),
	},
	(table) => [
		primaryKey({ columns: [table.albumMbid, table.disc, table.position] }),
		index("album_track_song_idx").on(table.songMbid),
	],
);

/**
 * Music diary. Separate from `log` on purpose: code that reads `log` treats a
 * row without a game as a film or show.
 */
export const musicLog = pgTable(
	"music_log",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		albumMbid: text("album_mbid").references(() => album.mbid, {
			onDelete: "restrict",
		}),
		songMbid: text("song_mbid").references(() => song.mbid, {
			onDelete: "restrict",
		}),
		/** Albums only. */
		status: text("status").$type<MusicLogStatus>(),
		format: text("format").$type<MusicLogFormat>(),
		/** Tenths, 0–100, like `log.rating`. */
		rating: smallint("rating"),
		liked: boolean("liked").default(false).notNull(),
		note: text("note"),
		visibility: contentVisibility("visibility").default("public").notNull(),
		listenedAt: timestamp("listened_at").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		check(
			"music_log_album_xor_song",
			sql`(${table.albumMbid} IS NULL) <> (${table.songMbid} IS NULL)`,
		),
		check(
			"music_log_rating_range",
			sql`${table.rating} IS NULL OR ${table.rating} BETWEEN 0 AND 100`,
		),
		uniqueIndex("music_log_user_album_uk")
			.on(table.userId, table.albumMbid)
			.where(sql`${table.albumMbid} IS NOT NULL`),
		uniqueIndex("music_log_user_song_uk")
			.on(table.userId, table.songMbid)
			.where(sql`${table.songMbid} IS NOT NULL`),
		index("music_log_user_listened_idx").on(table.userId, table.listenedAt),
		index("music_log_album_idx").on(table.albumMbid),
		index("music_log_song_idx").on(table.songMbid),
	],
);

/** Listen later: albums a person means to play. */
export const musicSaved = pgTable(
	"music_saved",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		albumMbid: text("album_mbid")
			.notNull()
			.references(() => album.mbid, { onDelete: "restrict" }),
		addedAt: timestamp("added_at").defaultNow().notNull(),
	},
	(table) => [primaryKey({ columns: [table.userId, table.albumMbid] })],
);

export const musicConnection = pgTable(
	"music_connection",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").$type<MusicProvider>().notNull(),
		/** The person's name on that service, when it gives one. */
		accountName: text("account_name"),
		/** AES-256-GCM, see `apps/server/src/lib/music/token-box.ts`. */
		accessTokenEnc: text("access_token_enc"),
		refreshTokenEnc: text("refresh_token_enc"),
		expiresAt: timestamp("expires_at"),
		/** The service refused the saved session; only the person can fix it. */
		needsReconnect: boolean("needs_reconnect").default(false).notNull(),
		showListening: boolean("show_listening").default(true).notNull(),
		connectedAt: timestamp("connected_at").defaultNow().notNull(),
		lastSyncedAt: timestamp("last_synced_at"),
	},
	(table) => [primaryKey({ columns: [table.userId, table.provider] })],
);

/** Albums from a connected service. Deleted when it is disconnected. */
export const musicLibraryAlbum = pgTable(
	"music_library_album",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").$type<MusicProvider>().notNull(),
		externalId: text("external_id").notNull(),
		title: text("title").notNull(),
		artistName: text("artist_name").notNull(),
		coverUrl: text("cover_url"),
		url: text("url"),
		playCount: integer("play_count"),
		addedAt: timestamp("added_at"),
		/** Order the service gave, for services without an added date. */
		position: integer("position").notNull(),
		/** Sense album, once matched. */
		albumMbid: text("album_mbid"),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.provider, table.externalId] }),
	],
);

/** Songs from a connected service. Deleted when it is disconnected. */
export const musicLibrarySong = pgTable(
	"music_library_song",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").$type<MusicProvider>().notNull(),
		externalId: text("external_id").notNull(),
		title: text("title").notNull(),
		artistName: text("artist_name").notNull(),
		albumTitle: text("album_title"),
		coverUrl: text("cover_url"),
		url: text("url"),
		/** Favorited on that service. It never becomes a heart in the diary. */
		isFavorite: boolean("is_favorite").default(false).notNull(),
		/** Order the service gave. */
		position: integer("position").notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.provider, table.externalId] }),
	],
);

/** Recent plays from a connected service. Replaced on every sync. */
export const musicListen = pgTable(
	"music_listen",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").$type<MusicProvider>().notNull(),
		position: smallint("position").notNull(),
		title: text("title").notNull(),
		artistName: text("artist_name").notNull(),
		albumTitle: text("album_title"),
		coverUrl: text("cover_url"),
		url: text("url"),
		/** Null when the service doesn't say (Apple Music). */
		playedAt: timestamp("played_at"),
		albumMbid: text("album_mbid"),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.provider, table.position] }),
	],
);

/** Artists a person favorited, with the bell for their new releases. */
export const musicArtistFavorite = pgTable(
	"music_artist_favorite",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		artistMbid: text("artist_mbid").notNull(),
		name: text("name").notNull(),
		photoUrl: text("photo_url"),
		alertsEnabled: boolean("alerts_enabled").default(true).notNull(),
		/** Albums this person was already told about. */
		announced: jsonb("announced").$type<string[]>().default([]).notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.artistMbid] }),
		index("music_artist_favorite_artist_idx").on(table.artistMbid),
	],
);
