import { describe, expect, test } from "bun:test";

import { gameSearchHitToCatalogHit } from "./game-search-hit";

const row = { igdbId: 9655, title: "HuniePop", coverUrl: "/c.jpg" };

describe("gameSearchHitToCatalogHit", () => {
	test("keeps the NSFW flag the server sent", () => {
		expect(gameSearchHitToCatalogHit({ ...row, nsfw: true })).toEqual({
			id: 9655,
			title: "HuniePop",
			poster_url: "/c.jpg",
			nsfw: true,
		});
	});

	test("an older response without the flag is not NSFW", () => {
		expect(gameSearchHitToCatalogHit(row).nsfw).toBe(false);
	});
});
