import { describe, expect, test } from "bun:test";

import { createAdultKeywordTitles } from "./adult-keyword-titles";

/** Three pages of two ids each, counting how often TMDb is asked. */
function pagedSource() {
	const asked: number[] = [];
	return {
		asked,
		fetchPage: async (_kind: "movie" | "tv", page: number) => {
			asked.push(page);
			return { ids: [page * 10, page * 10 + 1], totalPages: 3 };
		},
	};
}

describe("createAdultKeywordTitles", () => {
	test("collects the ids of every page", async () => {
		const titles = createAdultKeywordTitles(pagedSource().fetchPage);
		expect([...(await titles.ids("movie"))].sort()).toEqual([
			10, 11, 20, 21, 30, 31,
		]);
	});

	test("asks TMDb once, however many searches need the list", async () => {
		const source = pagedSource();
		const titles = createAdultKeywordTitles(source.fetchPage);
		await Promise.all([titles.ids("movie"), titles.ids("movie")]);
		await titles.ids("movie");
		expect(source.asked.sort()).toEqual([1, 2, 3]);
	});

	test("a failed load leaves search working and is tried again later", async () => {
		let now = 0;
		let isDown = true;
		const titles = createAdultKeywordTitles(
			async () => {
				if (isDown) throw new Error("TMDb is down");
				return { ids: [7], totalPages: 1 };
			},
			() => now,
		);
		expect((await titles.ids("tv")).size).toBe(0);
		isDown = false;
		expect((await titles.ids("tv")).size).toBe(0);
		now += 60 * 60 * 1000;
		expect([...(await titles.ids("tv"))]).toEqual([7]);
	});
});
