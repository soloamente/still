import { describe, expect, test } from "bun:test";

import type { CinemaCardData } from "./levels";
import { findCinemaCardUpgrade } from "./upgrade";

const cardWith = (films: number): CinemaCardData => ({
	films,
	levels: [
		{ id: "ticket", films: 1, reachedAt: null },
		{ id: "member", films: 10, reachedAt: null },
		{ id: "premium", films: 50, reachedAt: null },
	],
});

describe("findCinemaCardUpgrade", () => {
	test("says nothing without films", () => {
		expect(findCinemaCardUpgrade(cardWith(0), null)).toBeNull();
	});

	test("announces the first ticket", () => {
		expect(findCinemaCardUpgrade(cardWith(1), null)).toEqual({
			from: null,
			to: "ticket",
		});
	});

	test("stays quiet for an old diary on a new device", () => {
		expect(findCinemaCardUpgrade(cardWith(23), null)).toBeNull();
	});

	test("announces the film that reaches a level", () => {
		expect(findCinemaCardUpgrade(cardWith(10), null)).toEqual({
			from: "ticket",
			to: "member",
		});
	});

	test("covers levels skipped since the last announcement, once", () => {
		expect(findCinemaCardUpgrade(cardWith(61), "ticket")).toEqual({
			from: "ticket",
			to: "premium",
		});
		expect(findCinemaCardUpgrade(cardWith(61), "premium")).toBeNull();
	});
});
