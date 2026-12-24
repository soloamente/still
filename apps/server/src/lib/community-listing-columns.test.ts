import { describe, expect, test } from "bun:test";

import {
	COMMUNITY_GAME_COLUMNS,
	COMMUNITY_MOVIE_COLUMNS,
	COMMUNITY_TV_COLUMNS,
} from "./community-listing-columns";

describe("community listing columns", () => {
	test("never include the cached provider payloads", () => {
		const names = [
			COMMUNITY_MOVIE_COLUMNS,
			COMMUNITY_TV_COLUMNS,
			COMMUNITY_GAME_COLUMNS,
		].flatMap((columns) => Object.values(columns).map((column) => column.name));

		expect(names).not.toContain("tmdb_json");
		expect(names).not.toContain("detail_payload");
		expect(names).not.toContain("price_payload");
	});
});
