import { describe, expect, test } from "bun:test";

import type { DiaryMetalTier } from "./diary-metal-tier";
import {
	buildMonthRecapCategories,
	type MonthRecapEntry,
} from "./month-recap-query";

function entry(rank: number): MonthRecapEntry {
	return {
		rank,
		userId: `user-${rank}`,
		handle: `patron${rank}`,
		displayName: `Patron ${rank}`,
		image: null,
		avatarIsAnimated: false,
		diaryMetalTier: null satisfies DiaryMetalTier | null,
		planTier: "still",
		staffRole: null,
		count: 10 - rank,
	};
}

describe("buildMonthRecapCategories", () => {
	test("omits categories with no entries", () => {
		const categories = buildMonthRecapCategories([
			{ id: "films", title: "Most films watched", entries: [] },
			{ id: "tv", title: "Most TV watched", entries: [entry(1)] },
			{
				id: "reviews",
				title: "Most reviews published",
				entries: [entry(1), entry(2)],
			},
		]);

		expect(categories).toHaveLength(2);
		expect(categories.map((c) => c.id)).toEqual(["tv", "reviews"]);
		expect(categories[0]?.entries).toHaveLength(1);
		expect(categories[1]?.entries).toHaveLength(2);
	});

	test("returns empty array when every category is empty", () => {
		expect(
			buildMonthRecapCategories([
				{ id: "films", title: "Most films watched", entries: [] },
				{ id: "tv", title: "Most TV watched", entries: [] },
				{ id: "reviews", title: "Most reviews published", entries: [] },
			]),
		).toEqual([]);
	});

	test("drops idle patrons, but tops an even board up to odd with one 0", () => {
		const idle = (rank: number) => ({ ...entry(rank), count: 0 });
		const categories = buildMonthRecapCategories([
			{
				id: "films",
				title: "Most films watched",
				entries: [entry(1), entry(2), idle(3), idle(4)],
			},
			{ id: "tv", title: "Most TV watched", entries: [idle(1)] },
			{
				id: "reviews",
				title: "Most reviews published",
				entries: [entry(1), idle(2), idle(3)],
			},
		]);

		expect(categories.map((c) => c.id)).toEqual(["films", "reviews"]);
		expect(categories[0]?.entries.map((e) => [e.rank, e.count])).toEqual([
			[1, 9],
			[2, 8],
			[3, 0],
		]);
		expect(categories[1]?.entries.map((e) => e.rank)).toEqual([1]);
	});
});
