import { describe, expect, test } from "bun:test";

import {
	catalogueLinkTarget,
	findPastedCatalogueLink,
} from "@/lib/pasted-catalogue-link";

const HOST = "sense.example";
const target = (raw: string) => catalogueLinkTarget(raw, HOST);

describe("catalogueLinkTarget", () => {
	test("reads film, show and people links from each known site", () => {
		expect(target("https://sense.example/movies/693134")).toEqual({
			source: "tmdb",
			kind: "movie",
			tmdbId: 693134,
		});
		expect(target("https://sense.example/people/1190668?tab=x")).toEqual({
			source: "tmdb",
			kind: "person",
			tmdbId: 1190668,
		});
		expect(
			target(
				"https://www.themoviedb.org/movie/693134-dune-part-two?language=pt",
			),
		).toEqual({ source: "tmdb", kind: "movie", tmdbId: 693134 });
		expect(target("themoviedb.org/tv/1399/season/1")).toEqual({
			source: "tmdb",
			kind: "tv",
			tmdbId: 1399,
		});
		expect(target("https://m.imdb.com/title/tt15239678/?ref_=nv")).toEqual({
			source: "imdb",
			imdbId: "tt15239678",
		});
		expect(target("https://www.imdb.com/pt/name/nm3154303/")).toEqual({
			source: "imdb",
			imdbId: "nm3154303",
		});
		expect(target("https://letterboxd.com/film/dune-part-two/")).toEqual({
			source: "letterboxd",
			slug: "dune-part-two",
		});
		expect(target("https://letterboxd.com/ada/film/dune-2021/1/")).toEqual({
			source: "letterboxd",
			slug: "dune-2021",
		});
	});

	test("ignores look-alike hosts, other pages and other schemes", () => {
		for (const raw of [
			"https://imdb.com@evil.test/title/tt15239678/",
			"https://imdb.com.evil.test/title/tt15239678/",
			"https://notimdb.com/title/tt15239678/",
			"https://imdb.com/chart/top/",
			"https://boxd.it/abcd",
			"https://sense.example/movies/popular",
			"https://sense.example/profile/ada",
			"https://www.themoviedb.org/movie/0",
			"https://www.themoviedb.org/movie/99999999999999999999",
			"javascript:alert(1)//imdb.com/title/tt15239678",
			"http://",
			"tt15239678",
		]) {
			expect(target(raw)).toBeNull();
		}
	});
});

describe("findPastedCatalogueLink", () => {
	const find = (pasted: string) => {
		const link = findPastedCatalogueLink(pasted, HOST);
		return link ? pasted.slice(link.start, link.end) : null;
	};

	test("finds the link inside a sentence, without the punctuation around it", () => {
		expect(
			find("watch (https://imdb.com/title/tt15239678/), it is great"),
		).toBe("https://imdb.com/title/tt15239678/");
		expect(find("  https://imdb.com/title/tt15239678  \n")).toBe(
			"https://imdb.com/title/tt15239678",
		);
	});

	test("stays quiet for plain text, several links and very long pastes", () => {
		expect(find("just some words. And/or more")).toBeNull();
		expect(
			find(
				"https://imdb.com/title/tt15239678 https://imdb.com/title/tt1160419",
			),
		).toBeNull();
		expect(
			find(`https://imdb.com/title/tt15239678 ${"a ".repeat(3000)}`),
		).toBeNull();
	});
});
