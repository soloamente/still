import { describe, expect, test } from "bun:test";

import {
	type LikedTitle,
	likedTitlesFromDiary,
	similarLikedTitles,
} from "./taste-similar-titles";

const row = (tmdbId: number, rating: number | null) => ({
	tmdbId,
	title: `Film ${tmdbId}`,
	posterPath: "/p.jpg",
	genreIds: [18, 53],
	year: 2010,
	originalLanguage: "en",
	rating,
});
const liked = (tmdbId: number, over: Partial<LikedTitle> = {}): LikedTitle => ({
	...row(tmdbId, 80),
	rating: 80,
	...over,
});
const target = { genreIds: [18, 53], year: 2010, originalLanguage: "en" };

describe("likedTitlesFromDiary", () => {
	test("keeps titles rated 7 or higher", () => {
		const titles = likedTitlesFromDiary([
			row(1, 95),
			row(2, 70),
			row(3, 60),
			row(4, null),
		]);
		expect(titles.map((t) => t.tmdbId)).toEqual([1, 2]);
	});

	test("uses the newest rating of a rewatched title", () => {
		expect(likedTitlesFromDiary([row(1, 50), row(1, 95)])).toEqual([]);
	});

	test("leaves out titles without a poster", () => {
		expect(likedTitlesFromDiary([{ ...row(1, 95), posterPath: null }])).toEqual(
			[],
		);
	});
});

describe("similarLikedTitles", () => {
	test("puts the closest titles first, three at most", () => {
		const titles = similarLikedTitles(target, [
			liked(1, { year: 1960 }),
			liked(2),
			liked(3, { originalLanguage: "ko" }),
			liked(4, { year: 2008 }),
		]);
		expect(titles.map((t) => t.tmdbId)).toEqual([2, 4, 1]);
	});

	test("one shared genre is not similar", () => {
		expect(
			similarLikedTitles(target, [liked(1, { genreIds: [18, 35, 10749] })]),
		).toEqual([]);
	});
});
