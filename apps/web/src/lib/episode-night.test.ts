import { describe, expect, test } from "bun:test";

import {
	continueWatchingMeta,
	dayKey,
	episodeNight,
	episodeNightLabel,
	finishesSeason,
	hasEpisodeAired,
	sortByEpisodeNight,
} from "./episode-night";
import type { TvWatchBundle, TvWatchNextEpisode } from "./tv-watch-types";

const TODAY = "2026-12-14";

const next = (
	airDate: string | null,
	previousAirDate: string | null = null,
): TvWatchNextEpisode => ({
	seasonNumber: 2,
	episodeNumber: 6,
	airDate,
	previousAirDate,
	seasonEpisodeCount: 10,
});

const bundle = (title: string, airDate: string | null): TvWatchBundle => ({
	watch: null,
	show: { tmdbId: 1, title, posterPath: null },
	watchedEpisodes: [],
	nextEpisode: airDate === null ? null : next(airDate),
});

describe("dayKey", () => {
	test("reads strings and the Date objects the API client can produce", () => {
		expect(dayKey("2026-12-14")).toBe("2026-12-14");
		expect(dayKey(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14");
	});

	test("rejects anything that is not a day", () => {
		for (const value of [
			null,
			undefined,
			"",
			"soon",
			"2026-13-40",
			new Date("x"),
		])
			expect(dayKey(value)).toBeNull();
	});
});

describe("episodeNight", () => {
	test("fills the edge between the last episode and the next", () => {
		expect(episodeNight(next("2026-12-17", "2026-12-10"), TODAY)).toEqual({
			state: "waiting",
			daysLeft: 3,
			fill: 4 / 7,
		});
	});

	test("has no fill without an earlier date", () => {
		expect(episodeNight(next("2026-12-17"), TODAY)).toMatchObject({
			fill: null,
		});
		expect(episodeNight(next("2026-12-17", "2026-12-17"), TODAY)).toMatchObject(
			{ fill: null },
		);
	});

	test("starts empty when the last episode is dated after today", () => {
		expect(episodeNight(next("2026-12-25", "2026-12-18"), TODAY)).toMatchObject(
			{ fill: 0 },
		);
	});

	test("is today on the air date, and new for the following week", () => {
		expect(episodeNight(next("2026-12-14"), TODAY).state).toBe("today");
		expect(episodeNight(next("2026-12-13"), TODAY).state).toBe("out");
		expect(episodeNight(next("2026-12-07"), TODAY).state).toBe("out");
		expect(episodeNight(next("2026-12-06"), TODAY).state).toBe("catching-up");
	});

	test("is catching up without a date or a next episode", () => {
		expect(episodeNight(next(null), TODAY).state).toBe("catching-up");
		expect(episodeNight(null, TODAY).state).toBe("catching-up");
	});

	test("counts calendar days across a clock change", () => {
		expect(episodeNight(next("2027-03-29"), "2027-03-27")).toMatchObject({
			daysLeft: 2,
		});
	});
});

test("labels never mention a time", () => {
	const label = (airDate: string) =>
		episodeNightLabel(episodeNight(next(airDate), TODAY));
	expect(label("2026-12-14")).toBe("Out today");
	expect(label("2026-12-15")).toBe("Tomorrow");
	expect(label("2026-12-17")).toBe("In 3 days");
	expect(label("2026-12-12")).toBe("New episode");
	expect(label("2026-01-01")).toBeNull();
});

test("knows when a check finished the season", () => {
	const marked = next(null);
	expect(finishesSeason(marked, { ...marked, episodeNumber: 7 })).toBe(false);
	expect(finishesSeason(marked, { ...marked, seasonNumber: 3 })).toBe(true);
	expect(finishesSeason(marked, null)).toBe(true);
});

test("orders today, new, catching up, then waiting by nearest date", () => {
	const items = [
		bundle("waiting far", "2026-12-30"),
		bundle("catching up 1", "2026-01-01"),
		bundle("waiting near", "2026-12-16"),
		bundle("new", "2026-12-12"),
		bundle("catching up 2", null),
		bundle("today", "2026-12-14"),
	];
	const before = [...items];
	expect(
		sortByEpisodeNight(items, TODAY).map((item) => item.show?.title),
	).toEqual([
		"today",
		"new",
		"catching up 1",
		"catching up 2",
		"waiting near",
		"waiting far",
	]);
	expect(items).toEqual(before);
});

test("puts the episode's number before where it stands", () => {
	expect(continueWatchingMeta(next(null), "New episode")).toBe(
		"S2 E6 · New episode",
	);
	expect(continueWatchingMeta(next(null), null)).toBe("S2 E6");
});

test("only an episode with a past or present air date can be marked", () => {
	expect(hasEpisodeAired(next("2026-01-01"), TODAY)).toBe(true);
	expect(hasEpisodeAired(next(TODAY), TODAY)).toBe(true);
	expect(hasEpisodeAired(next("2026-12-15"), TODAY)).toBe(false);
	expect(hasEpisodeAired(next(null), TODAY)).toBe(false);
	expect(hasEpisodeAired(null, TODAY)).toBe(false);
});
