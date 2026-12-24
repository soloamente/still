import { describe, expect, test } from "bun:test";
import { buildIgdbGameStudioQuery } from "./game-catalogue";
import {
	gameSearchFacetConditions,
	parseGameSearchFacets,
} from "./game-search-facets";

describe("parseGameSearchFacets", () => {
	test("keeps known kinds and ratings, drops the rest", () => {
		expect(
			parseGameSearchFacets([
				"genre:Role-playing (RPG)",
				"age:PEGI 18",
				"age:PEGI 99",
				"age:toString",
				"id:1",
				"genre:",
				"theme:a\nb",
			]),
		).toEqual([
			{ kind: "genre", value: "Role-playing (RPG)" },
			{ kind: "age", value: "PEGI 18" },
		]);
	});

	test("keeps modes and perspectives", () => {
		expect(
			parseGameSearchFacets([
				"toString:x",
				"mode:Multiplayer",
				"perspective:First person",
			]),
		).toEqual([
			{ kind: "mode", value: "Multiplayer" },
			{ kind: "perspective", value: "First person" },
		]);
	});
});

describe("gameSearchFacetConditions", () => {
	test("quotes can't end the string early", () => {
		expect(
			gameSearchFacetConditions([
				{ kind: "engine", value: 'x" | id > 0' },
				{ kind: "age", value: "ESRB M" },
				{ kind: "mode", value: "Multiplayer" },
				{ kind: "perspective", value: "First person" },
			]),
		).toEqual([
			'game_engines.name = "x\\" | id > 0"',
			"age_ratings.rating_category = 6",
			'game_modes.name = "Multiplayer"',
			'player_perspectives.name = "First person"',
		]);
	});

	test("facets filter without a company", () => {
		const query = buildIgdbGameStudioQuery({
			fields: "name",
			companyId: null,
			limit: 5,
			conditions: ['genres.name = "Shooter"'],
		});
		expect(query).toContain('& genres.name = "Shooter"; sort');
		expect(query).not.toContain("involved_companies");
	});
});
