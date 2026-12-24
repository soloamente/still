import { describe, expect, test } from "bun:test";
import {
	IGDB_CHARACTER_FIELDS,
	mapIgdbCharacters,
	mergeGameCredits,
} from "./game-credits-merge";

describe("mapIgdbCharacters", () => {
	test("maps names and mug shots; skips nameless rows", () => {
		expect(
			mapIgdbCharacters([
				{ name: "Judy Álvarez", mug_shot: { image_id: "abc123" } },
				{ name: "Panam" },
				{ name: "  " },
			]),
		).toEqual([
			{
				name: "Judy Álvarez",
				imageUrl:
					"https://images.igdb.com/igdb/image/upload/t_cover_big/abc123.jpg",
			},
			{ name: "Panam", imageUrl: null },
		]);
		expect(IGDB_CHARACTER_FIELDS).toBe("name,mug_shot.image_id");
	});
});

describe("mergeGameCredits", () => {
	test("attaches IGDB portraits by accent-insensitive name, actors first, IGDB-only after", () => {
		const credits = mergeGameCredits(
			{
				cast: [
					{
						character: "Judy Alvarez",
						actor: {
							name: "Carla Tassara",
							imageUrl: null,
							tmdbPersonId: null,
						},
					},
				],
				crew: [
					{
						role: "director",
						name: "Adam Badowski",
						imageUrl: null,
						tmdbPersonId: null,
					},
				],
			},
			[
				{ name: "Panam", imageUrl: "https://images.igdb.com/p.jpg" },
				{ name: "Judy Álvarez", imageUrl: "https://images.igdb.com/j.jpg" },
			],
		);
		expect(credits).toEqual({
			cast: [
				{
					character: "Judy Alvarez",
					characterImageUrl: "https://images.igdb.com/j.jpg",
					actor: { name: "Carla Tassara", imageUrl: null, tmdbPersonId: null },
				},
				{
					character: "Panam",
					characterImageUrl: "https://images.igdb.com/p.jpg",
					actor: null,
				},
			],
			crew: [
				{
					role: "director",
					name: "Adam Badowski",
					imageUrl: null,
					tmdbPersonId: null,
				},
			],
		});
	});

	test("works with no Wikidata match at all", () => {
		expect(
			mergeGameCredits({ cast: [], crew: [] }, [
				{ name: "Arthur Morgan", imageUrl: null },
			]),
		).toEqual({
			cast: [
				{ character: "Arthur Morgan", characterImageUrl: null, actor: null },
			],
			crew: [],
		});
	});

	test("IGDB-only characters with a portrait come first", () => {
		const credits = mergeGameCredits({ cast: [], crew: [] }, [
			{ name: "Molly", imageUrl: null },
			{ name: "Arthur Morgan", imageUrl: "https://images.igdb.com/a.jpg" },
		]);
		expect(credits.cast.map((c) => c.character)).toEqual([
			"Arthur Morgan",
			"Molly",
		]);
	});
});

test("drops artless misspellings but keeps numbered and gendered names", () => {
	const names = [
		"Emhyr Var Emreis",
		"Emhyr Var Empris",
		"Avallac'h",
		"Avalllac'h",
		"Marcello",
		"Marcella",
		"Soldier 01",
		"Soldier 02",
	];
	const { cast } = mergeGameCredits(
		{ cast: [], crew: [] },
		names.map((name) => ({ name, imageUrl: null })),
	);
	expect(cast.map((entry) => entry.character)).toEqual([
		"Emhyr Var Emreis",
		"Avallac'h",
		"Marcello",
		"Marcella",
		"Soldier 01",
		"Soldier 02",
	]);
});
