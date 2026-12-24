import { describe, expect, test } from "bun:test";

import {
	heroCardIds,
	initialHeroCardOrder,
	neighbourAfterRemoval,
	nextHeroCardOrder,
} from "./hero-card-order";

describe("heroCardIds", () => {
	test("caps the row and always keeps the current title", () => {
		expect(heroCardIds([1, 2, 3, 4, 5], 5, 3)).toEqual([1, 2, 5]);
		expect(heroCardIds([1, 2, 3, 4, 5], 2, 3)).toEqual([1, 2, 3]);
	});
});

describe("initialHeroCardOrder", () => {
	test("puts a neighbour on both sides of today's pick", () => {
		// Ranked 1..8, pick is 4: the two weakest matches sit to its left.
		expect(initialHeroCardOrder([1, 2, 3, 4, 5, 6, 7, 8], 4)).toEqual([
			7, 8, 4, 1, 2, 3, 5, 6,
		]);
	});

	test("keeps the pick first when there are too few cards to split", () => {
		expect(initialHeroCardOrder([1, 2], 2)).toEqual([2, 1]);
		expect(initialHeroCardOrder([], null)).toEqual([]);
	});
});

describe("nextHeroCardOrder", () => {
	const base = { previousActiveId: 1, patronMoved: false };

	test("rebuilds around a pick that resolved late", () => {
		expect(
			nextHeroCardOrder({
				...base,
				previous: [4, 5, 1, 2, 3],
				ids: [1, 2, 3, 4, 5],
				activeId: 3,
			}),
		).toEqual([4, 5, 3, 1, 2]);
	});

	test("never reshuffles once the patron has moved", () => {
		const previous = [4, 5, 1, 2, 3];
		expect(
			nextHeroCardOrder({
				previous,
				ids: [1, 2, 3, 4, 5],
				activeId: 3,
				previousActiveId: 1,
				patronMoved: true,
			}),
		).toEqual(previous);
	});

	test("a removed card's place is taken by the next pick, new titles join the end", () => {
		expect(
			nextHeroCardOrder({
				...base,
				previous: [4, 5, 1, 2, 3],
				ids: [2, 3, 4, 5, 6],
				activeId: 3,
			}),
		).toEqual([4, 5, 3, 2, 6]);
	});

	test("a side card can leave without moving the rest", () => {
		expect(
			nextHeroCardOrder({
				...base,
				previous: [4, 5, 1, 2, 3],
				ids: [1, 3, 4, 5],
				activeId: 1,
			}),
		).toEqual([4, 5, 1, 3]);
	});

	test("starts over when nothing carries across", () => {
		expect(
			nextHeroCardOrder({
				...base,
				previous: [1, 2],
				ids: [8, 9],
				activeId: 8,
			}),
		).toEqual([8, 9]);
	});
});

describe("neighbourAfterRemoval", () => {
	test("goes right, then left at the end of the row", () => {
		expect(neighbourAfterRemoval([1, 2, 3], 2)).toBe(3);
		expect(neighbourAfterRemoval([1, 2, 3], 3)).toBe(2);
		expect(neighbourAfterRemoval([1], 1)).toBeNull();
		expect(neighbourAfterRemoval([1, 2], 9)).toBeNull();
	});
});
