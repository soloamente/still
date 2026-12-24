import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

import type { LinkMatch } from "../lib/link-match";

let signedIn = true;
mock.module("@still/env/server", () => ({ env: { TMDB_API_KEY: "test" } }));
mock.module("../context", () => ({
	context: new Elysia({ name: "context" }).derive({ as: "scoped" }, () => ({
		user: signedIn ? { id: "user_1" } : null,
	})),
}));
mock.module("../lib/adult-content-user-pref", () => ({
	getShowAdultContentForUser: async () => false,
}));
mock.module("../lib/tmdb-poster-language", () => ({
	getTmdbLanguageForUser: async () => "en-US",
}));
const match: LinkMatch = {
	kind: "movie",
	tmdbId: 693134,
	label: "Dune: Part Two",
	imageUrl: null,
	year: "2024",
};
const findLinkMatch = mock(
	async (_target: unknown) => match as LinkMatch | null,
);
mock.module("../lib/link-match", () => ({ findLinkMatch }));

const { linkMatchRoute } = await import("./link-match");
const get = (query: string) =>
	linkMatchRoute.handle(
		new Request(`http://localhost/api/link-match?${query}`),
	);

describe("GET /api/link-match", () => {
	beforeEach(() => {
		signedIn = true;
		findLinkMatch.mockClear();
	});

	test("names a title from an IMDb id or a TMDB id", async () => {
		const imdb = await get("imdbId=tt15239678");
		expect(await imdb.json()).toEqual({ match });
		expect(findLinkMatch.mock.calls[0]?.[0]).toEqual({ imdbId: "tt15239678" });
		await get("kind=movie&tmdbId=693134");
		expect(findLinkMatch.mock.calls[1]?.[0]).toEqual({
			kind: "movie",
			tmdbId: 693134,
		});
	});

	test("refuses addresses and malformed ids before looking anything up", async () => {
		for (const query of [
			"imdbId=https%3A%2F%2Fevil.test",
			"imdbId=tt1%2F..%2F..",
			"kind=movie&tmdbId=-1",
			"kind=game&tmdbId=1",
			"kind=movie",
			"",
		]) {
			expect((await get(query)).status).toBeGreaterThanOrEqual(400);
		}
		expect(findLinkMatch).not.toHaveBeenCalled();
	});

	test("asks guests to sign in", async () => {
		signedIn = false;
		expect((await get("imdbId=tt15239678")).status).toBe(401);
	});

	test("has no suggestion when the lookup fails", async () => {
		findLinkMatch.mockImplementationOnce(async () => {
			throw new Error("TMDb 404");
		});
		const res = await get("imdbId=tt15239678");
		expect(await res.json()).toEqual({ match: null });
	});
});
