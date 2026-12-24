import { describe, expect, test } from "bun:test";

import { gameSearchStudioById } from "./game-search-studios";

describe("gameSearchStudioById", () => {
	test("returns the curated Nintendo company", () => {
		expect(gameSearchStudioById("70")?.name).toBe("Nintendo");
		expect(gameSearchStudioById(70)?.domain).toBe("nintendo.com");
	});

	test("rejects ids that are not on the rail", () => {
		expect(gameSearchStudioById("41077")).toBeNull();
		expect(gameSearchStudioById("")).toBeNull();
		expect(gameSearchStudioById("nope")).toBeNull();
		expect(gameSearchStudioById(null)).toBeNull();
	});
});
