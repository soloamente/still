import { describe, expect, test } from "bun:test";

import { continueWatchingSeasonLeftLabel } from "./continue-watching-season-progress";

describe("continueWatchingSeasonLeftLabel", () => {
	test("counts the unwatched episodes of the season", () => {
		expect(
			continueWatchingSeasonLeftLabel({
				nextEpisode: {
					seasonNumber: 2,
					episodeNumber: 5,
					seasonEpisodeCount: 10,
				},
				watchedEpisodes: [
					{ seasonNumber: 2, episodeNumber: 1, watchedAt: "" },
					{ seasonNumber: 2, episodeNumber: 3, watchedAt: "" },
					{ seasonNumber: 2, episodeNumber: 4, watchedAt: "" },
				],
			}),
		).toBe("7 left this season");
	});

	test("returns null without season total", () => {
		expect(
			continueWatchingSeasonLeftLabel({
				nextEpisode: {
					seasonNumber: 1,
					episodeNumber: 2,
				},
				watchedEpisodes: [],
			}),
		).toBe(null);
	});

	test("ignores other seasons", () => {
		expect(
			continueWatchingSeasonLeftLabel({
				nextEpisode: {
					seasonNumber: 2,
					episodeNumber: 2,
					seasonEpisodeCount: 8,
				},
				watchedEpisodes: [
					{ seasonNumber: 1, episodeNumber: 99, watchedAt: "" },
					{ seasonNumber: 2, episodeNumber: 1, watchedAt: "" },
				],
			}),
		).toBe("7 left this season");
	});
});
