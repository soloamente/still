import { describe, expect, test } from "bun:test";
import {
	mapGameAgeRatings,
	mapGameFacts,
	mapGameLanguages,
	mapGameLinks,
	mapGameReleases,
} from "./game-igdb-facts";

describe("mapGameReleases", () => {
	test("keeps the earliest date per platform, oldest platform first", () => {
		expect(
			mapGameReleases([
				{ date: 1666656000, platform: { name: "Nintendo Switch" } },
				{ date: 1488499200, platform: { name: "Nintendo Switch" } },
				{ date: 1431993600, platform: { name: "PlayStation 4" } },
				{ date: null, platform: { name: "Xbox One" } },
				{ date: 1431993600, platform: null },
			]),
		).toEqual([
			{ platform: "PlayStation 4", date: "2015-05-19" },
			{ platform: "Nintendo Switch", date: "2017-03-03" },
		]);
	});
});

describe("mapGameAgeRatings", () => {
	test("keeps ESRB then PEGI and drops other boards", () => {
		expect(
			mapGameAgeRatings([
				{ organization: { name: "USK" }, rating_category: { rating: "18" } },
				{ organization: { name: "PEGI" }, rating_category: { rating: "18" } },
				{ organization: { name: "ESRB" }, rating_category: { rating: "M" } },
			]),
		).toEqual([
			{ board: "ESRB", label: "M" },
			{ board: "PEGI", label: "18" },
		]);
	});
});

describe("mapGameLanguages", () => {
	test("merges support types into one row per language", () => {
		expect(
			mapGameLanguages([
				{
					language: { name: "Polish" },
					language_support_type: { name: "Audio" },
				},
				{
					language: { name: "Polish" },
					language_support_type: { name: "Subtitles" },
				},
				{
					language: { name: "Arabic" },
					language_support_type: { name: "Interface" },
				},
				{ language: { name: "Czech" } },
			]),
		).toEqual([
			{ name: "Arabic", audio: false, subtitles: false, interface: true },
			{ name: "Polish", audio: true, subtitles: true, interface: false },
		]);
	});
});

describe("mapGameLinks", () => {
	test("orders by kind and refuses unsafe or mislabelled URLs", () => {
		expect(
			mapGameLinks([
				{
					url: "https://reddit.com.evil.test/r/x",
					type: { type: "Subreddit" },
				},
				{
					url: "https://www.reddit.com/r/witcher",
					type: { type: "Subreddit" },
				},
				{ url: "javascript:alert(1)", type: { type: "Official Website" } },
				{
					url: "http://www.thewitcher.com",
					type: { type: "Official Website" },
				},
				{
					url: "https://store.steampowered.com/app/1",
					type: { type: "Steam" },
				},
			]),
		).toEqual([
			{ kind: "official", url: "http://www.thewitcher.com/" },
			{ kind: "reddit", url: "https://www.reddit.com/r/witcher" },
		]);
	});
});

test("companies merge roles and leave out support studios", () => {
	expect(
		mapGameFacts({
			involved_companies: [
				{ company: { id: 1, name: "Maker" }, developer: true },
				{ company: { id: 1, name: "Maker" }, publisher: true },
				{ company: { id: 2, name: "Porter" }, developer: false },
			],
		}).companies,
	).toEqual([
		{ id: 1, name: "Maker", logoUrl: null, developer: true, publisher: true },
	]);
});

test("an empty IGDB row maps to empty facts", () => {
	expect(mapGameFacts({})).toEqual({
		companies: [],
		themes: [],
		engines: [],
		releases: [],
		ageRatings: [],
		languages: [],
		links: [],
	});
});
