import { describe, expect, test } from "bun:test";

import { findNextInSeason } from "./tv-next-episode";

const episode = (episode_number: number, air_date: string | null) => ({
	season_number: 2,
	episode_number,
	name: `Episode ${episode_number}`,
	air_date,
	still_path: `/still-${episode_number}.jpg`,
});

describe("findNextInSeason", () => {
	test("returns the next episode and the air date before it", () => {
		const season = {
			episode_count: 3,
			episodes: [
				episode(1, "2026-12-04"),
				episode(2, "2026-12-11"),
				episode(3, "2026-12-18"),
			],
		};
		const result = findNextInSeason(season, new Set(["2:1", "2:2"]), null);
		expect(result.next).toEqual({
			seasonNumber: 2,
			episodeNumber: 3,
			episodeName: "Episode 3",
			airDate: "2026-12-18",
			previousAirDate: "2026-12-11",
			stillPath: "/still-3.jpg",
			seasonEpisodeCount: 3,
		});
	});

	test("carries the last air date over to the next season", () => {
		const season = { episode_count: 1, episodes: [episode(1, "2026-12-04")] };
		const done = findNextInSeason(season, new Set(["2:1"]), "2025-01-01");
		expect(done).toEqual({ next: null, previousAirDate: "2026-12-04" });
	});

	test("keeps the earlier date when an episode has none", () => {
		const season = {
			episode_count: 2,
			episodes: [episode(1, null), episode(2, "2026-12-18")],
		};
		const result = findNextInSeason(season, new Set(["2:1"]), "2026-11-01");
		expect(result.next?.previousAirDate).toBe("2026-11-01");
	});

	test("uses the larger of the two episode counts", () => {
		const season = { episode_count: 8, episodes: [episode(1, null)] };
		const result = findNextInSeason(season, new Set(), null);
		expect(result.next?.seasonEpisodeCount).toBe(8);
	});
});
