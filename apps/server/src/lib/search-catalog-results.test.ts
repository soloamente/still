import { describe, expect, test } from "bun:test";

import {
	buildGameSearchHit,
	buildListSearchHit,
	filterGameSearchRows,
	shouldSearchGamesOnly,
} from "./search-catalog-results";

describe("search catalog results — games", () => {
	test("Games media tag searches games only", () => {
		expect(shouldSearchGamesOnly("game")).toBe(true);
		expect(shouldSearchGamesOnly("movie")).toBe(false);
		expect(shouldSearchGamesOnly("tv")).toBe(false);
	});

	test("game hit includes cover, title, and /games/[id]", () => {
		expect(
			buildGameSearchHit({
				igdbId: 1942,
				title: "Portal",
				coverUrl: "https://images.igdb.com/cover.jpg",
			}),
		).toEqual({
			listingKind: "game",
			igdbId: 1942,
			title: "Portal",
			coverUrl: "https://images.igdb.com/cover.jpg",
			href: "/games/1942",
			nsfw: false,
		});
	});

	test("game hit says when its cover is NSFW", () => {
		const hit = buildGameSearchHit({
			igdbId: 9655,
			title: "HuniePop",
			coverUrl: null,
			nsfw: true,
		});
		expect(hit.nsfw).toBe(true);
	});

	test("mixed rows drop films when building game-only results", () => {
		const rows = filterGameSearchRows([
			{ listingKind: "game", igdbId: 1, title: "Portal" },
			{ listingKind: "movie", tmdbId: 99, title: "Heat" },
		] as const);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ listingKind: "game" });
	});

	test("a games list result includes kind games", () => {
		expect(
			buildListSearchHit({
				id: "lst_games",
				title: "My RPGs",
				kind: "games",
				coverUrl: null,
			}).kind,
		).toBe("games");
	});
});
