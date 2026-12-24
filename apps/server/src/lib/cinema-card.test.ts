import { describe, expect, test } from "bun:test";

import { buildCinemaCard, CINEMA_CARD_LEVELS } from "./cinema-card";

describe("buildCinemaCard", () => {
	test("has no level reached without films", () => {
		const card = buildCinemaCard([]);
		expect(card.films).toBe(0);
		expect(card.levels).toHaveLength(CINEMA_CARD_LEVELS.length);
		expect(card.levels.every((level) => level.reachedAt === null)).toBe(true);
	});

	test("dates each reached level by its film and leaves the rest open", () => {
		const card = buildCinemaCard([
			{ position: 1, total: 12, watchedAt: "2026-01-02 10:00:00" },
			{
				position: "10",
				total: "12",
				watchedAt: new Date("2026-03-04T00:00:00Z"),
			},
		]);
		expect(card.films).toBe(12);
		expect(card.levels.slice(0, 3)).toEqual([
			{ id: "ticket", films: 1, reachedAt: "2026-01-02T10:00:00.000Z" },
			{ id: "member", films: 10, reachedAt: "2026-03-04T00:00:00.000Z" },
			{ id: "premium", films: 50, reachedAt: null },
		]);
	});
});
