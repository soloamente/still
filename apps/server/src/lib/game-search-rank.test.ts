import { describe, expect, test } from "bun:test";

import { rankGameMatches } from "./game-search-rank";

const game = (igdbId: number, title: string) => ({ igdbId, title });
const titles = (
	query: string,
	rows: { igdbId: number; title: string }[],
	ratings: Record<number, number> = {},
) =>
	rankGameMatches(
		query,
		rows.map((row) => ({ ...row, popularity: ratings[row.igdbId] ?? null })),
	).map((row) => row.title);

describe("rankGameMatches", () => {
	test("leads with the exact title, the best known one first", () => {
		expect(
			titles(
				"portal",
				[
					game(1, "Portal Maze 2"),
					game(2, "Portal"),
					game(3, "Portal"),
					game(4, "Portal 2"),
				],
				{ 2: 3, 3: 4000, 4: 5000 },
			),
		).toEqual(["Portal", "Portal 2", "Portal", "Portal Maze 2"]);
	});

	test("an unknown exact title gives way to a famous game, not to other unknowns", () => {
		expect(
			titles(
				"zelda",
				[game(1, "Zelda Clone"), game(2, "Zelda"), game(3, "Zelda: Ocarina")],
				{ 3: 2203 },
			),
		).toEqual(["Zelda: Ocarina", "Zelda", "Zelda Clone"]);
	});

	test("puts games without the typed words last, however well known", () => {
		expect(
			titles(
				"zel link",
				[game(1, "Doom"), game(2, "Zelda: Link's Awakening")],
				{
					1: 9000,
				},
			),
		).toEqual(["Zelda: Link's Awakening", "Doom"]);
	});

	test("ignores accents and punctuation", () => {
		expect(
			titles("pokemon red", [game(1, "Pokémon Blue"), game(2, "Pokémon: Red")]),
		).toEqual(["Pokémon: Red", "Pokémon Blue"]);
	});

	test("keeps the given order when nothing sets games apart", () => {
		const rows = [game(1, "Mario Kart A"), game(2, "Mario Kart B")];
		expect(titles("mario", rows)).toEqual(["Mario Kart A", "Mario Kart B"]);
		expect(titles("  ", rows)).toEqual(["Mario Kart A", "Mario Kart B"]);
	});
});
