import { describe, expect, test } from "bun:test";

import {
	type CinemaCardData,
	cinemaCardNextLine,
	cinemaCardProgress,
	currentCinemaCardLevel,
	nextCinemaCardLevel,
} from "./levels";

function cardWith(films: number): CinemaCardData {
	return {
		films,
		levels: (
			[
				["ticket", 1],
				["member", 10],
				["premium", 50],
				["deluxe", 150],
				["black", 500],
				["lifetime", 1000],
			] as const
		).map(([id, threshold]) => ({ id, films: threshold, reachedAt: null })),
	};
}

describe("cinema card levels", () => {
	test("has no level before the first film", () => {
		const card = cardWith(0);
		expect(currentCinemaCardLevel(card)).toBeNull();
		expect(nextCinemaCardLevel(card)?.id).toBe("ticket");
		expect(cinemaCardNextLine(card)).toBe("1 more for Ticket");
	});

	test("upgrades exactly at the threshold", () => {
		expect(currentCinemaCardLevel(cardWith(49))?.id).toBe("member");
		expect(currentCinemaCardLevel(cardWith(50))?.id).toBe("premium");
	});

	test("measures progress between the two levels around it", () => {
		expect(cinemaCardProgress(cardWith(30))).toBe(0.5);
		expect(cinemaCardProgress(cardWith(50))).toBe(0);
	});

	test("stops at the top level", () => {
		const card = cardWith(1174);
		expect(currentCinemaCardLevel(card)?.id).toBe("lifetime");
		expect(cinemaCardNextLine(card)).toBeNull();
		expect(cinemaCardProgress(card)).toBe(1);
	});
});
