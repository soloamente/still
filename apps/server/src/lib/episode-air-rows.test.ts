import { describe, expect, test } from "bun:test";

import { buildEpisodeAirRows } from "./episode-air-rows";

const ep = (season: number, episode: number, air: string | null) => ({
	id: season * 100 + episode,
	name: `E${episode}`,
	season_number: season,
	episode_number: episode,
	air_date: air,
	still_path: null,
});

const seasonOf = (number: number, episodes: ReturnType<typeof ep>[]) => ({
	id: number,
	name: `Season ${number}`,
	poster_path: null,
	season_number: number,
	episode_count: episodes.length,
	episodes,
});

describe("buildEpisodeAirRows", () => {
	test("keeps the last aired episode when nothing is upcoming", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(3, 8, "2025-05-01"),
					next_episode_to_air: null,
				},
				null,
				"2026-12-15",
			),
		).toEqual([{ seasonNumber: 3, episodeNumber: 8, airDate: "2025-05-01" }]);
	});

	test("keeps season episodes from 14 days back to 60 days ahead", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(2, 2, "2026-12-08"),
					next_episode_to_air: ep(2, 3, "2026-12-15"),
				},
				seasonOf(2, [
					ep(2, 1, "2026-11-20"),
					ep(2, 2, "2026-12-08"),
					ep(2, 3, "2026-12-15"),
					ep(2, 4, "2027-03-01"),
				]),
				"2026-12-15",
			),
		).toEqual([
			{ seasonNumber: 2, episodeNumber: 2, airDate: "2026-12-08" },
			{ seasonNumber: 2, episodeNumber: 3, airDate: "2026-12-15" },
		]);
	});

	test("keeps the previous finale beside a new season's premiere", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(4, 6, "2025-01-10"),
					next_episode_to_air: ep(5, 1, "2026-12-20"),
				},
				seasonOf(5, [ep(5, 1, "2026-12-20")]),
				"2026-12-15",
			),
		).toEqual([
			{ seasonNumber: 4, episodeNumber: 6, airDate: "2025-01-10" },
			{ seasonNumber: 5, episodeNumber: 1, airDate: "2026-12-20" },
		]);
	});

	test("drops episodes with no date or a malformed date", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(1, 1, ""),
					next_episode_to_air: ep(1, 2, null),
				},
				null,
				"2026-12-15",
			),
		).toEqual([]);
	});
});
