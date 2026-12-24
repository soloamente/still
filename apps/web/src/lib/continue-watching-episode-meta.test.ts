import { describe, expect, test } from "bun:test";

import { getContinueWatchingNewEpisodeTag } from "./continue-watching-episode-meta";

describe("getContinueWatchingNewEpisodeTag", () => {
	test("returns New episode when air date is recent and episode not logged", () => {
		expect(
			getContinueWatchingNewEpisodeTag({
				nextEpisode: {
					seasonNumber: 1,
					episodeNumber: 8,
					airDate: "2026-11-04",
				},
				watchedEpisodes: [{ seasonNumber: 1, episodeNumber: 7, watchedAt: "" }],
				nowMs: new Date("2026-11-06T12:00:00Z").getTime(),
			}),
		).toBe("New episode");
	});

	test("returns null when the episode is already logged", () => {
		expect(
			getContinueWatchingNewEpisodeTag({
				nextEpisode: {
					seasonNumber: 1,
					episodeNumber: 8,
					airDate: "2026-11-04",
				},
				watchedEpisodes: [{ seasonNumber: 1, episodeNumber: 8, watchedAt: "" }],
				nowMs: new Date("2026-11-06T12:00:00Z").getTime(),
			}),
		).toBe(null);
	});

	test("returns null when the air date is too old", () => {
		expect(
			getContinueWatchingNewEpisodeTag({
				nextEpisode: {
					seasonNumber: 1,
					episodeNumber: 2,
					airDate: "2026-10-01",
				},
				watchedEpisodes: [],
				nowMs: new Date("2026-11-06T12:00:00Z").getTime(),
			}),
		).toBe(null);
	});

	test("returns null without an air date", () => {
		expect(
			getContinueWatchingNewEpisodeTag({
				nextEpisode: {
					seasonNumber: 1,
					episodeNumber: 2,
					airDate: null,
				},
				watchedEpisodes: [],
				nowMs: new Date("2026-11-06T12:00:00Z").getTime(),
			}),
		).toBe(null);
	});
});
