import { describe, expect, test } from "bun:test";

import {
	creditsSceneNote,
	finishTimeLabel,
	movieFactRows,
	nextEpisodeNote,
	resolveViewerRegion,
	resolveWatchAnswer,
	tvFactRows,
} from "./listing-answers";

const provider = (id: number, name: string, priority = id) => ({
	provider_id: id,
	provider_name: name,
	logo_path: `/${id}.jpg`,
	display_priority: priority,
});

describe("resolveWatchAnswer", () => {
	test("leads with streaming, in the service's own order", () => {
		const answer = resolveWatchAnswer(
			{
				US: {
					flatrate: [provider(2, "Hulu"), provider(1, "Netflix")],
					rent: [provider(3, "Apple TV")],
				},
			},
			"US",
		);
		expect(answer?.label).toBe("Stream on Netflix and 1 more");
		expect(answer?.logos).toHaveLength(2);
	});

	test("hides reseller channels and ad tiers behind the main service", () => {
		const answer = resolveWatchAnswer(
			{
				US: {
					flatrate: [
						provider(1, "Netflix Standard with Ads", 0),
						provider(2, "Netflix", 1),
						provider(3, "HBO Max Amazon Channel", 2),
					],
				},
			},
			"US",
		);
		expect(answer?.label).toBe("Stream on Netflix");
	});

	test("keeps a reseller channel when it is the only way to stream", () => {
		const answer = resolveWatchAnswer(
			{ US: { flatrate: [provider(3, "MUBI Amazon Channel")] } },
			"US",
		);
		expect(answer?.label).toBe("Stream on MUBI Amazon Channel");
	});

	test("falls back to renting, then buying", () => {
		expect(
			resolveWatchAnswer({ GB: { rent: [provider(3, "Apple TV")] } }, "GB")
				?.label,
		).toBe("Rent on Apple TV");
		expect(
			resolveWatchAnswer({ GB: { buy: [provider(3, "Apple TV")] } }, "GB")
				?.label,
		).toBe("Buy on Apple TV");
	});

	test("says so when it is only available elsewhere", () => {
		const answer = resolveWatchAnswer(
			{ US: { flatrate: [provider(1, "Netflix")] } },
			"PT",
		);
		expect(answer?.label).toBe("Not at home in Portugal yet");
		expect(answer?.logos).toEqual([]);
	});

	test("writes country names the way people say them", () => {
		const netflix = { flatrate: [provider(1, "Netflix")] };
		expect(resolveWatchAnswer({ GB: netflix }, "GB")?.country).toBe(
			"the United Kingdom",
		);
		expect(resolveWatchAnswer({ PT: netflix }, "PT")?.country).toBe("Portugal");
	});

	test("has no answer without data", () => {
		expect(resolveWatchAnswer(undefined, "US")).toBeNull();
		expect(resolveWatchAnswer({}, "US")).toBeNull();
	});

	test("without a country it only offers the list", () => {
		expect(
			resolveWatchAnswer({ US: { flatrate: [provider(1, "Netflix")] } }, null)
				?.label,
		).toBe("See where to watch");
	});
});

describe("resolveViewerRegion", () => {
	const headers = (entries: Record<string, string>) => new Headers(entries);

	test("the saved country wins and is not a guess", () => {
		expect(
			resolveViewerRegion("pt", headers({ "x-vercel-ip-country": "US" })),
		).toEqual({ region: "PT", isGuess: false });
	});

	test("uses the connection's country, then the browser language", () => {
		expect(
			resolveViewerRegion(null, headers({ "x-vercel-ip-country": "BR" })),
		).toEqual({ region: "BR", isGuess: true });
		expect(
			resolveViewerRegion(
				null,
				headers({ "accept-language": "en-GB,en;q=0.9" }),
			),
		).toEqual({ region: "GB", isGuess: true });
	});

	test("gives up quietly", () => {
		expect(
			resolveViewerRegion(null, headers({ "accept-language": "en" })),
		).toEqual({ region: null, isGuess: true });
	});
});

describe("creditsSceneNote", () => {
	test("reads the credits-scene tags", () => {
		expect(creditsSceneNote(["aftercreditsstinger"])).toBe(
			"There's a scene after the credits",
		);
		expect(creditsSceneNote(["duringcreditsstinger"])).toBe(
			"There's a scene during the credits",
		);
		expect(
			creditsSceneNote(["duringcreditsstinger", "aftercreditsstinger"]),
		).toBe("There are scenes during and after the credits");
	});

	test("never claims there is no scene", () => {
		expect(creditsSceneNote(["desert"])).toBeNull();
	});
});

describe("finishTimeLabel", () => {
	test("adds the runtime to now", () => {
		const now = new Date(2026, 11, 23, 19, 54);
		expect(finishTimeLabel(now, 167, "en-US")).toBe("10:41 PM");
	});
	test("needs a runtime", () => {
		expect(finishTimeLabel(new Date(), 0, "en-US")).toBeNull();
		expect(finishTimeLabel(new Date(), null, "en-US")).toBeNull();
	});
});

describe("nextEpisodeNote", () => {
	test("names the episode and its date", () => {
		expect(
			nextEpisodeNote(
				{ season_number: 3, episode_number: 4, air_date: "2027-01-08" },
				"2026-12-23",
			),
		).toBe("Season 3, episode 4 airs Friday, January 8");
	});
	test("says today and tomorrow", () => {
		const next = { season_number: 1, episode_number: 2 };
		expect(
			nextEpisodeNote({ ...next, air_date: "2026-12-23" }, "2026-12-23"),
		).toBe("Season 1, episode 2 airs today");
		expect(
			nextEpisodeNote({ ...next, air_date: "2026-12-24" }, "2026-12-23"),
		).toBe("Season 1, episode 2 airs tomorrow");
	});
	test("reads a date that arrives as a Date object", () => {
		expect(
			nextEpisodeNote(
				{
					season_number: 3,
					episode_number: 4,
					air_date: new Date("2027-01-08"),
				},
				"2026-12-23",
			),
		).toBe("Season 3, episode 4 airs Friday, January 8");
	});
	test("ignores past and missing dates", () => {
		expect(nextEpisodeNote(null, "2026-12-23")).toBeNull();
		expect(
			nextEpisodeNote(
				{ season_number: 1, episode_number: 2, air_date: "2026-12-01" },
				"2026-12-23",
			),
		).toBeNull();
	});
});

describe("fact rows", () => {
	test("film money, dates and themes, leaving out what is unknown", () => {
		const rows = movieFactRows({
			title: "Dune: Part Two",
			originalTitle: "Dune: Part Two",
			region: "US",
			json: {
				budget: 190_000_000,
				revenue: 714_844_358,
				keywords: {
					keywords: [{ name: "desert" }, { name: "aftercreditsstinger" }],
				},
				release_dates: {
					results: [
						{
							iso_3166_1: "US",
							release_dates: [
								{ type: 3, release_date: "2024-03-01T00:00:00.000Z" },
								{ type: 4, release_date: "2024-04-16T00:00:00.000Z" },
							],
						},
					],
				},
			},
		});
		const byLabel = Object.fromEntries(rows.map((r) => [r.label, r.value]));
		expect(byLabel).toEqual({
			"In theaters": "March 1, 2024",
			"At home": "April 16, 2024",
			Budget: "$190 million",
			"Box office": "$714.8 million",
			Themes: "Desert",
		});
	});

	test("release dates that arrive as Date objects", () => {
		const rows = movieFactRows({
			title: "A",
			originalTitle: null,
			region: "US",
			json: {
				release_dates: {
					results: [
						{
							iso_3166_1: "US",
							release_dates: [
								{ type: 3, release_date: new Date("2024-05-01") },
								{ type: 3, release_date: new Date("2024-03-01") },
							],
						},
					],
				},
			},
		});
		expect(rows).toEqual([{ label: "In theaters", value: "March 1, 2024" }]);
	});

	test("placeholder budgets are not shown", () => {
		const rows = movieFactRows({
			title: "A",
			originalTitle: null,
			region: null,
			json: { budget: 12, revenue: 0 },
		});
		expect(rows).toEqual([]);
	});

	test("show network, creator and original title", () => {
		const rows = tvFactRows({
			title: "Money Heist",
			originalTitle: "La casa de papel",
			firstAirDate: "2017-05-02",
			lastAirDate: "2021-12-03",
			json: {
				status: "Ended",
				spoken_languages: [{ english_name: "Spanish", name: "Español" }],
			},
		});
		expect(rows).toEqual([
			{ label: "Original title", value: "La casa de papel" },
			{ label: "First aired", value: "May 2, 2017" },
			{ label: "Ended", value: "December 3, 2021" },
			{ label: "Languages", value: "Spanish" },
		]);
	});
});
