import {
	date,
	index,
	integer,
	pgTable,
	smallint,
	unique,
} from "drizzle-orm/pg-core";

import { tv } from "./tv";

/**
 * Air dates of followed shows, 14 days back to 60 days ahead plus the latest
 * aired episode. Rebuilt per show at most once a day by the episode-night job.
 * Readers never touch `tv.tmdb_json`.
 */
export const tvEpisodeAir = pgTable(
	"tv_episode_air",
	{
		tvId: integer("tv_id")
			.notNull()
			.references(() => tv.tmdbId, { onDelete: "cascade" }),
		seasonNumber: smallint("season_number").notNull(),
		episodeNumber: smallint("episode_number").notNull(),
		airDate: date("air_date", { mode: "string" }).notNull(),
	},
	(table) => [
		unique("tv_episode_air_episode_unique").on(
			table.tvId,
			table.seasonNumber,
			table.episodeNumber,
		),
		index("tv_episode_air_date_idx").on(table.airDate),
	],
);
