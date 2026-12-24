import { describe, expect, test } from "bun:test";
import {
	commonsImageUrl,
	parseWikidataCredits,
	wikidataCreditsQuery,
} from "./game-wikidata-credits";

const b = (fields: Record<string, string>) =>
	Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { value: v }]));

describe("wikidataCreditsQuery", () => {
	test("matches by Steam id, then IGDB slug; rejects unsafe slugs", () => {
		expect(
			wikidataCreditsQuery({ steamAppId: 1091500, igdbSlug: null }),
		).toContain('wdt:P1733 "1091500"');
		expect(
			wikidataCreditsQuery({ steamAppId: null, igdbSlug: "halo-infinite" }),
		).toContain('wdt:P5794 "halo-infinite"');
		expect(
			wikidataCreditsQuery({ steamAppId: null, igdbSlug: 'x" }' }),
		).toBeNull();
		expect(
			wikidataCreditsQuery({ steamAppId: null, igdbSlug: null }),
		).toBeNull();
	});

	test("reads both credit shapes and the crew properties", () => {
		const q = wikidataCreditsQuery({ steamAppId: 1, igdbSlug: null }) ?? "";
		for (const token of [
			"P161",
			"P453",
			"P1441",
			"P725",
			"P57",
			"P58",
			"P86",
			"P287",
			"P162",
			"P407",
			"Q1860",
			"P4985",
			"P18",
		]) {
			expect(q).toContain(token);
		}
	});
});

describe("commonsImageUrl", () => {
	test("rewrites Special:FilePath to https with a width; rejects other hosts", () => {
		expect(
			commonsImageUrl(
				"http://commons.wikimedia.org/wiki/Special:FilePath/Keanu%20Reeves.jpg",
			),
		).toBe(
			"https://commons.wikimedia.org/wiki/Special:FilePath/Keanu%20Reeves.jpg?width=400",
		);
		expect(commonsImageUrl("https://evil.example/x.jpg")).toBeNull();
		expect(commonsImageUrl(undefined)).toBeNull();
	});
});

describe("parseWikidataCredits", () => {
	test("maps cast with characters, crew roles and TMDb ids; dedupes", () => {
		const json = {
			results: {
				bindings: [
					b({
						kind: "cast",
						personLabel: "Keanu Reeves",
						charLabel: "Johnny Silverhand",
						tmdb: "6384",
						img: "http://commons.wikimedia.org/wiki/Special:FilePath/K.jpg",
					}),
					b({
						kind: "cast",
						personLabel: "Keanu Reeves",
						charLabel: "Johnny Silverhand",
						tmdb: "6384",
					}),
					b({ kind: "cast", personLabel: "Cherami Leigh", charLabel: "V" }),
					b({ kind: "cast", personLabel: "Unnamed Role Actor" }),
					b({ kind: "cast", personLabel: "Q99999", charLabel: "Ghost" }),
					b({ kind: "crew", role: "director", personLabel: "Adam Badowski" }),
					b({
						kind: "crew",
						role: "composer",
						personLabel: "Marcin Przybyłowicz",
						tmdb: "notanumber",
					}),
					b({ kind: "crew", role: "janitor", personLabel: "Nope" }),
				],
			},
		};
		expect(parseWikidataCredits(json)).toEqual({
			cast: [
				{
					character: "Johnny Silverhand",
					actor: {
						name: "Keanu Reeves",
						imageUrl:
							"https://commons.wikimedia.org/wiki/Special:FilePath/K.jpg?width=400",
						tmdbPersonId: 6384,
					},
				},
				{
					character: "V",
					actor: { name: "Cherami Leigh", imageUrl: null, tmdbPersonId: null },
				},
			],
			crew: [
				{
					role: "director",
					name: "Adam Badowski",
					imageUrl: null,
					tmdbPersonId: null,
				},
				{
					role: "composer",
					name: "Marcin Przybyłowicz",
					imageUrl: null,
					tmdbPersonId: null,
				},
			],
		});
	});

	test("returns null for a malformed response (outage), empty lists for no rows", () => {
		expect(parseWikidataCredits(null)).toBeNull();
		expect(parseWikidataCredits({ results: { bindings: [] } })).toEqual({
			cast: [],
			crew: [],
		});
	});
});

describe("parseWikidataCredits unknown values", () => {
	test("skips Wikidata 'unknown value' blank nodes instead of using the URL as a name", () => {
		const parsed = parseWikidataCredits({
			results: {
				bindings: [
					b({
						kind: "cast",
						charLabel: "Roxy",
						personLabel:
							"http://www.wikidata.org/.well-known/genid/4384c2257194a3422f3fe9e5149a8741",
					}),
					b({
						kind: "cast",
						charLabel: "Lucia",
						personLabel: "Manni L. Perez",
					}),
					b({
						kind: "cast",
						charLabel: "http://www.wikidata.org/entity/Q1",
						personLabel: "Someone",
					}),
				],
			},
		});
		expect(parsed?.cast.map((entry) => entry.actor.name)).toEqual([
			"Manni L. Perez",
		]);
	});
});
