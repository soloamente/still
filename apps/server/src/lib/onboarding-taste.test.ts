import { describe, expect, test } from "bun:test";

import {
	dedupeOnboardingTaste,
	type OnboardingTasteItem,
	onboardingShowcaseItems,
	orderDeckTitles,
	planOnboardingTasteWrites,
} from "./onboarding-taste";

function rated(
	kind: OnboardingTasteItem["kind"],
	id: number,
	rating: number,
	liked = false,
): OnboardingTasteItem {
	return { kind, id, rating, liked };
}

describe("dedupeOnboardingTaste", () => {
	test("keeps the last score for a title and the first position", () => {
		expect(
			dedupeOnboardingTaste([
				rated("movie", 1, 40),
				rated("movie", 2, 70),
				rated("movie", 1, 90),
			]),
		).toEqual([rated("movie", 1, 90), rated("movie", 2, 70)]);
	});

	test("treats the same id in two kinds as two titles", () => {
		expect(
			dedupeOnboardingTaste([rated("movie", 1, 40), rated("tv", 1, 70)]),
		).toHaveLength(2);
	});
});

describe("planOnboardingTasteWrites", () => {
	test("updates titles that already have a log, so a resend adds nothing", () => {
		const items = [rated("movie", 1, 80), rated("game", 1, 90)];
		const plan = planOnboardingTasteWrites(
			items,
			new Map([["movie:1", "log_a"]]),
		);
		expect(plan.updates).toEqual([
			{ logId: "log_a", item: rated("movie", 1, 80) },
		]);
		expect(plan.inserts).toEqual([rated("game", 1, 90)]);
	});
});

describe("onboardingShowcaseItems", () => {
	test("puts favorites first, then the highest scores, four per side", () => {
		const items = [
			rated("movie", 1, 70),
			rated("movie", 2, 100),
			rated("tv", 3, 65, true),
			rated("movie", 4, 90),
			rated("movie", 5, 95),
			rated("game", 6, 80),
		];
		expect(onboardingShowcaseItems(items)).toEqual([
			{ kind: "tv", id: 3, logScope: "show" },
			{ kind: "movie", id: 2 },
			{ kind: "movie", id: 5 },
			{ kind: "movie", id: 4 },
			{ kind: "game", id: 6 },
		]);
	});

	test("leaves out titles scored under 6", () => {
		expect(onboardingShowcaseItems([rated("movie", 1, 59)])).toEqual([]);
	});
});

describe("orderDeckTitles", () => {
	test("follows the curated order and leaves out ids without a row", () => {
		expect(orderDeckTitles([3, 1, 2], [{ id: 1 }, { id: 3 }])).toEqual([
			{ id: 3 },
			{ id: 1 },
		]);
	});
});
