import { describe, expect, it } from "bun:test";

import { buildEpisodeRatings, seasonChunks } from "./tv-episode-ratings";

const TODAY = "2026-12-23";

function episode(n: number, over: Record<string, unknown> = {}) {
	return {
		episode_number: n,
		name: `Episode ${n}`,
		air_date: "2020-01-01",
		vote_average: 8,
		vote_count: 40,
		runtime: 50,
		still_path: `/s${n}.jpg`,
		...over,
	};
}

describe("buildEpisodeRatings", () => {
	it("averages scored episodes per season and adds up the runtime", () => {
		const result = buildEpisodeRatings(
			[
				{
					season_number: 1,
					episodes: [
						episode(1, { vote_average: 7 }),
						episode(2, { vote_average: 9 }),
					],
				},
			],
			TODAY,
		);

		expect(result.seasons).toHaveLength(1);
		expect(result.seasons[0]?.average).toBe(8);
		expect(result.totalMinutes).toBe(100);
	});

	it("gives unaired and unvoted episodes no score", () => {
		const result = buildEpisodeRatings(
			[
				{
					season_number: 1,
					episodes: [
						episode(1),
						episode(2, { air_date: "2027-02-01", vote_average: 10 }),
						episode(3, { vote_count: 0, vote_average: 0 }),
						episode(4, { air_date: null }),
					],
				},
			],
			TODAY,
		);

		expect(result.seasons[0]?.episodes.map((e) => e.score)).toEqual([
			8,
			null,
			null,
			null,
		]);
		expect(result.totalMinutes).toBe(100);
	});

	it("picks the best episode only from ones with enough votes", () => {
		const result = buildEpisodeRatings(
			[
				{
					season_number: 1,
					episodes: [
						episode(1, { vote_average: 10, vote_count: 2 }),
						episode(2, { vote_average: 9.1, vote_count: 60 }),
						episode(3, { vote_average: 8.2 }),
					],
				},
			],
			TODAY,
		);

		expect(result.best).toEqual({ season: 1, episode: 2 });
	});

	it("skips specials and empty seasons, and sorts what is left", () => {
		const result = buildEpisodeRatings(
			[
				{ season_number: 2, episodes: [episode(2), episode(1)] },
				{ season_number: 0, episodes: [episode(1)] },
				{ season_number: 3, episodes: [] },
				{ season_number: 1, episodes: [episode(1)] },
			],
			TODAY,
		);

		expect(result.seasons.map((s) => s.season)).toEqual([1, 2]);
		expect(result.seasons[1]?.episodes.map((e) => e.episode)).toEqual([1, 2]);
	});

	it("has no best episode when nothing is scored", () => {
		expect(buildEpisodeRatings([], TODAY)).toEqual({
			seasons: [],
			best: null,
			totalMinutes: 0,
		});
	});
});

describe("seasonChunks", () => {
	it("splits seasons into requests TMDb accepts", () => {
		const chunks = seasonChunks(Array.from({ length: 45 }, (_, i) => i + 1));
		expect(chunks.map((c) => c.length)).toEqual([20, 20, 5]);
	});
});
