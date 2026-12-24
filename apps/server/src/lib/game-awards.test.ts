import { describe, expect, test } from "bun:test";
import {
	loadGameAwards,
	parseWikidataGameAwards,
	splitAwardLabel,
} from "./game-awards";

describe("splitAwardLabel", () => {
	test("splits dashed ceremony and category", () => {
		expect(splitAwardLabel("The Game Awards − Game of the Year")).toEqual({
			ceremony: "The Game Awards",
			category: "Game of the Year",
		});
	});

	test("splits '<Award> for <category>' into a plural ceremony", () => {
		expect(splitAwardLabel("Steam Award for Best Environment")).toEqual({
			ceremony: "Steam Awards",
			category: "Best Environment",
		});
	});

	test("keeps a bare award name as the ceremony", () => {
		expect(splitAwardLabel("Spiel des Jahres")).toEqual({
			ceremony: "Spiel des Jahres",
			category: null,
		});
	});
});

describe("parseWikidataGameAwards", () => {
	const binding = (label: string, status: string, year?: string) => ({
		awardLabel: { value: label },
		status: { value: status },
		...(year ? { year: { value: year } } : {}),
	});

	test("puts wins first, newest first, and drops unlabelled ids", () => {
		const awards = parseWikidataGameAwards({
			results: {
				bindings: [
					binding(
						"Golden Joystick Awards − Best Visual Design",
						"nominated",
						"2014-01-01T00:00:00Z",
					),
					binding(
						"The Game Awards − Game of the Year",
						"won",
						"2015-12-03T00:00:00Z",
					),
					binding("Q123456", "won"),
				],
			},
		});
		expect(awards).toEqual([
			{
				ceremony: "The Game Awards",
				category: "Game of the Year",
				status: "won",
				year: 2015,
			},
			{
				ceremony: "Golden Joystick Awards",
				category: "Best Visual Design",
				status: "nominated",
				year: 2014,
			},
		]);
	});

	test("a win replaces a nomination for the same award and year", () => {
		const awards = parseWikidataGameAwards({
			results: {
				bindings: [
					binding("BAFTA Games Award for Story", "nominated", "2016"),
					binding("BAFTA Games Award for Story", "won", "2016"),
				],
			},
		});
		expect(awards).toHaveLength(1);
		expect(awards[0]?.status).toBe("won");
	});
});

describe("loadGameAwards", () => {
	const igdb = async () => [{ slug: "elden-ring" }];

	test("throws when Wikidata is down instead of answering no awards", async () => {
		await expect(
			loadGameAwards({
				igdbId: 1,
				steamAppId: 2,
				igdb,
				wikidata: async () => null,
			}),
		).rejects.toThrow("Wikidata awards");
	});

	test("asks by Steam app id and IGDB slug", async () => {
		let asked = "";
		await loadGameAwards({
			igdbId: 1,
			steamAppId: 1245620,
			igdb,
			wikidata: async (query) => {
				asked = query;
				return { results: { bindings: [] } };
			},
		});
		expect(asked).toContain('"1245620"');
		expect(asked).toContain('"elden-ring"');
	});
});
