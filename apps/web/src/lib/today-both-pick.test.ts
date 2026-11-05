import { describe, expect, test } from "bun:test";

import { pickBothHero, type ScoredHeroCandidate } from "./today-both-pick";

const film = (tmdbId: number, score: number): ScoredHeroCandidate => ({
	tmdbId,
	mediaKind: "movie",
	score,
});
const show = (tmdbId: number, score: number): ScoredHeroCandidate => ({
	tmdbId,
	mediaKind: "tv",
	score,
});

describe("pickBothHero", () => {
	test("the higher score wins, and a tie keeps the film", () => {
		expect(
			pickBothHero({
				films: [film(1, 4)],
				series: [show(1, 9)],
				seriesGate: "ready",
				skipped: [],
			}),
		).toEqual(show(1, 9));
		expect(
			pickBothHero({
				films: [film(2, 5)],
				series: [show(8, 5)],
				seriesGate: "ready",
				skipped: [],
			}),
		).toEqual(film(2, 5));
	});

	test("few logged shows leaves series out", () => {
		expect(
			pickBothHero({
				films: [film(2, 1)],
				series: [show(8, 99)],
				seriesGate: "few-shows",
				skipped: [],
			}),
		).toEqual(film(2, 1));
	});

	test("a thin series pool leaves series out", () => {
		expect(
			pickBothHero({
				films: [film(2, 1)],
				series: [show(8, 99)],
				seriesGate: "thin-pool",
				skipped: [],
			}),
		).toEqual(film(2, 1));
	});

	test("skip uses media kind because ids overlap", () => {
		expect(
			pickBothHero({
				films: [film(5, 1)],
				series: [show(5, 9)],
				seriesGate: "ready",
				skipped: [{ tmdbId: 5, mediaKind: "tv" }],
			}),
		).toEqual(film(5, 1));
	});

	test("pick another is the next highest remaining title", () => {
		expect(
			pickBothHero({
				films: [film(1, 3), film(2, 1)],
				series: [show(7, 4)],
				seriesGate: "ready",
				skipped: [{ tmdbId: 7, mediaKind: "tv" }],
			}),
		).toEqual(film(1, 3));
	});
});
