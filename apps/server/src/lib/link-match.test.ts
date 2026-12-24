import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = Record<string, unknown>;
let found: {
	movie_results?: Row[];
	tv_results?: Row[];
	person_results?: Row[];
};
const hideAdult = async (rows: Row[], showAdult: boolean) =>
	showAdult ? rows : rows.filter((row) => !row.adult);
mock.module("./adult-content-catalogue-filter", () => ({
	filterMovieCatalogueResults: hideAdult,
	filterTvCatalogueResults: hideAdult,
}));
mock.module("./tmdb", () => ({
	tmdbApi: {
		findByImdbId: async () => found,
		personBasic: async (id: number) => ({
			id,
			name: "Ada",
			profile_path: null,
		}),
	},
	tmdbImg: {
		poster: (path: string | null) => (path ? `poster${path}` : null),
		profile: (path: string | null) => path,
	},
}));

const { findLinkMatch } = await import("./link-match");
const imdb = { imdbId: "tt0000001" };
const opts = { language: "en-US", showAdultContent: false };
const film = {
	id: 1,
	title: "Dune",
	release_date: "2021-09-15",
	poster_path: "/a",
};

describe("findLinkMatch", () => {
	beforeEach(() => {
		found = {};
	});

	test("reads films, shows and people from one IMDb lookup", async () => {
		found = { movie_results: [film] };
		expect(await findLinkMatch(imdb, opts)).toEqual({
			kind: "movie",
			tmdbId: 1,
			label: "Dune",
			imageUrl: "poster/a",
			year: "2021",
		});
		found = { tv_results: [{ id: 2, name: "Dark", poster_path: null }] };
		expect((await findLinkMatch(imdb, opts))?.kind).toBe("tv");
		found = { person_results: [{ id: 3, name: "Ada", profile_path: null }] };
		expect((await findLinkMatch(imdb, opts))?.kind).toBe("person");
	});

	test("finds nothing for an unknown id", async () => {
		expect(await findLinkMatch(imdb, opts)).toBeNull();
	});

	test("respects the adult content setting", async () => {
		found = { movie_results: [{ ...film, adult: true }] };
		expect(await findLinkMatch(imdb, opts)).toBeNull();
		expect(
			await findLinkMatch(imdb, { ...opts, showAdultContent: true }),
		).not.toBeNull();
	});

	test("looks a person up by TMDB id", async () => {
		expect(
			(await findLinkMatch({ kind: "person", tmdbId: 9 }, opts))?.tmdbId,
		).toBe(9);
	});
});
