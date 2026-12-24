import { describe, expect, test } from "bun:test";
import {
	loadGameCredits,
	loadGameMedia,
	WikidataCreditsUnavailable,
	withTmdbPortraits,
} from "./game-media-credits";

describe("loadGameMedia", () => {
	test("Steam games map appdetails", async () => {
		const media = await loadGameMedia({
			igdbId: 1,
			steamAppId: 10,
			igdb: async () => null,
			steamDetails: async () => ({
				screenshots: [
					{
						path_thumbnail: "https://a.steamstatic.com/t.jpg",
						path_full: "https://a.steamstatic.com/f.jpg",
					},
				],
			}),
		});
		expect(media.screens).toHaveLength(1);
	});

	test("throws on a Steam outage so the miss is not cached", async () => {
		await expect(
			loadGameMedia({
				igdbId: 1,
				steamAppId: 10,
				igdb: async () => null,
				steamDetails: async () => null,
			}),
		).rejects.toThrow();
	});

	test("non-Steam games use IGDB", async () => {
		const media = await loadGameMedia({
			igdbId: 1,
			steamAppId: null,
			igdb: async () => [{ videos: [{ id: 1, video_id: "dQw4w9WgXcQ" }] }],
			steamDetails: async () => null,
		});
		expect(media.trailers[0]?.source).toEqual({
			kind: "youtube",
			videoId: "dQw4w9WgXcQ",
		});
	});
});

describe("loadGameCredits", () => {
	test("merges Wikidata and IGDB", async () => {
		const credits = await loadGameCredits({
			igdbId: 1,
			steamAppId: 10,
			igdb: async (path) =>
				path === "characters" ? [{ name: "V" }] : [{ slug: "cyberpunk-2077" }],
			wikidata: async () => ({ results: { bindings: [] } }),
		});
		expect(credits.cast).toEqual([
			{ character: "V", characterImageUrl: null, actor: null },
		]);
	});

	test("retries IGDB once after a rate-limited burst", async () => {
		let calls = 0;
		const credits = await loadGameCredits({
			igdbId: 1,
			steamAppId: 10,
			igdb: async () => {
				calls += 1;
				return calls === 1 ? null : [{ name: "V" }];
			},
			wikidata: async () => ({ results: { bindings: [] } }),
		});
		expect(calls).toBe(2);
		expect(credits.cast).toEqual([
			{ character: "V", characterImageUrl: null, actor: null },
		]);
	});

	test("throws when Wikidata is down", async () => {
		await expect(
			loadGameCredits({
				igdbId: 1,
				steamAppId: 10,
				igdb: async () => [],
				wikidata: async () => null,
			}),
		).rejects.toThrow();
	});

	test("a Wikidata outage carries the IGDB characters", async () => {
		const failure = await loadGameCredits({
			igdbId: 1,
			steamAppId: 10,
			igdb: async () => [{ name: "Ciri" }],
			wikidata: async () => null,
		}).catch((error: unknown) => error);
		expect(failure).toBeInstanceOf(WikidataCreditsUnavailable);
		expect(
			(failure as WikidataCreditsUnavailable).igdbOnly.cast.map(
				(entry) => entry.character,
			),
		).toEqual(["Ciri"]);
	});

	test("throws when IGDB characters are down", async () => {
		await expect(
			loadGameCredits({
				igdbId: 1,
				steamAppId: 10,
				igdb: async () => null,
				wikidata: async () => ({ results: { bindings: [] } }),
			}),
		).rejects.toThrow();
	});
});

describe("withTmdbPortraits", () => {
	test("swaps in TMDb headshots and keeps Commons when TMDb has none", async () => {
		const credits = await withTmdbPortraits(
			{
				cast: [
					{
						character: "Johnny Silverhand",
						characterImageUrl: null,
						actor: {
							name: "Keanu Reeves",
							imageUrl: "https://commons.wikimedia.org/k.jpg",
							tmdbPersonId: 6384,
						},
					},
					{
						character: "V",
						characterImageUrl: null,
						actor: {
							name: "Cherami Leigh",
							imageUrl: "https://commons.wikimedia.org/c.jpg",
							tmdbPersonId: 1,
						},
					},
				],
				crew: [
					{ role: "director", name: "A", imageUrl: null, tmdbPersonId: null },
				],
			},
			async (id) => (id === 6384 ? "/keanu.jpg" : null),
		);
		expect(credits.cast[0]?.actor?.imageUrl).toBe(
			"https://image.tmdb.org/t/p/w185/keanu.jpg",
		);
		expect(credits.cast[1]?.actor?.imageUrl).toBe(
			"https://commons.wikimedia.org/c.jpg",
		);
		expect(credits.crew[0]?.imageUrl).toBeNull();
	});
});
