import { describe, expect, test } from "bun:test";

import { groupPosterPathsByPatron } from "./leaderboard-posters";

describe("groupPosterPathsByPatron", () => {
	test("keeps each patron's posters in the order they arrive", () => {
		const grouped = groupPosterPathsByPatron([
			{ userId: "a", posterPath: "/new.jpg" },
			{ userId: "a", posterPath: "/old.jpg" },
			{ userId: "b", posterPath: "/only.jpg" },
		]);

		expect(grouped.get("a")).toEqual(["/new.jpg", "/old.jpg"]);
		expect(grouped.get("b")).toEqual(["/only.jpg"]);
	});

	test("skips titles without artwork", () => {
		const grouped = groupPosterPathsByPatron([
			{ userId: "a", posterPath: null },
		]);

		expect(grouped.has("a")).toBe(false);
	});
});
