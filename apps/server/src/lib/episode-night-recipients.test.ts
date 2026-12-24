import { describe, expect, test } from "bun:test";

import {
	type EpisodeNightCandidate,
	episodeNightCopy,
	pickEpisodeNightGroups,
} from "./episode-night-recipients";

// 18:00 UTC: inside the window for UTC (18h) and Rome (19h), outside it for Tokyo (03h).
const RUN = Date.UTC(2026, 11, 15, 18);

const base: EpisodeNightCandidate = {
	userId: "u1",
	timeZone: "Europe/Rome",
	tvId: 95396,
	showTitle: "Severance",
	seasonNumber: 2,
	episodeNumber: 6,
	airDate: "2026-12-15",
	lastSeason: 2,
	unwatchedBefore: 0,
};

describe("pickEpisodeNightGroups", () => {
	test("one group per person, dated on their own calendar", () => {
		const groups = pickEpisodeNightGroups([base], RUN);
		expect(groups).toHaveLength(1);
		expect(groups[0]?.localDate).toBe("2026-12-15");
	});

	test("skips people outside 15:00 to 21:00", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, timeZone: "Asia/Tokyo" }], RUN),
		).toEqual([]);
	});

	test("skips an episode that airs on another local day", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, airDate: "2026-12-16" }], RUN),
		).toEqual([]);
	});

	test("skips people 4 or more episodes behind", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, unwatchedBefore: 4 }], RUN),
		).toEqual([]);
		expect(
			pickEpisodeNightGroups([{ ...base, unwatchedBefore: 3 }], RUN),
		).toHaveLength(1);
	});

	test("skips people more than one season back", () => {
		expect(pickEpisodeNightGroups([{ ...base, lastSeason: 0 }], RUN)).toEqual(
			[],
		);
		expect(
			pickEpisodeNightGroups(
				[{ ...base, seasonNumber: 1, lastSeason: null }],
				RUN,
			),
		).toHaveLength(1);
	});

	test("groups several shows for one person", () => {
		const groups = pickEpisodeNightGroups(
			[
				base,
				{
					...base,
					tvId: 136315,
					showTitle: "The Bear",
					seasonNumber: 4,
					lastSeason: 4,
				},
			],
			RUN,
		);
		expect(groups).toHaveLength(1);
		expect(groups[0]?.shows.map((s) => s.title)).toEqual([
			"Severance",
			"The Bear",
		]);
	});
});

describe("episodeNightCopy", () => {
	const show = (title: string, tvId: number, episodes: [number, number][]) => ({
		tvId,
		title,
		episodes: episodes.map(([seasonNumber, episodeNumber]) => ({
			seasonNumber,
			episodeNumber,
		})),
	});

	test("one show, one episode, never the episode title", () => {
		expect(episodeNightCopy([show("Severance", 95396, [[2, 6]])])).toEqual({
			title: "Severance airs today",
			body: "Season 2, episode 6",
			href: "/tv/95396#tv-section-progress",
		});
	});

	test("one show, a whole season", () => {
		expect(
			episodeNightCopy([
				show("Slow Horses", 95480, [
					[5, 1],
					[5, 2],
					[5, 6],
				]),
			]),
		).toEqual({
			title: "Slow Horses season 5 airs today",
			body: "Episodes 1 to 6",
			href: "/tv/95480#tv-section-progress",
		});
	});

	test("several shows open Home", () => {
		expect(
			episodeNightCopy([
				show("Severance", 1, [[2, 6]]),
				show("The Bear", 2, [[4, 1]]),
				show("Slow Horses", 3, [[5, 2]]),
			]),
		).toEqual({
			title: "3 of your shows air today",
			body: "Severance, The Bear, Slow Horses",
			href: "/home",
		});
	});

	test("more than three shows", () => {
		expect(
			episodeNightCopy([
				show("A", 1, [[1, 1]]),
				show("B", 2, [[1, 1]]),
				show("C", 3, [[1, 1]]),
				show("D", 4, [[1, 1]]),
				show("E", 5, [[1, 1]]),
			]).body,
		).toBe("A, B, C and 2 more");
	});
});
