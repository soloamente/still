import { afterAll, describe, expect, mock, test } from "bun:test";
import * as realDb from "@still/db";
import * as realCommunity from "./listing-community-stats-cache";
import * as realLoggedShows from "./taste-logged-tv-shows";
import { toTasteMatchedDiscoveryPayload } from "./taste-matched-discovery";
import * as realStratified from "./taste-stratified-candidates-tv";
import { tvTasteIsColdStart } from "./taste-tv-shows";
import * as realTmdb from "./tmdb";

/**
 * Which series-gate branch `buildTasteMatchedDiscoveryForTv` should hit.
 * The scorer still runs; these doubles only stand in for Neon and TMDb.
 */
const gate: { kind: "few-shows" | "thin-pool" | "ready" } = {
	kind: "few-shows",
};

/** Drizzle builder that resolves to no rows. The gate tests never need catalogue data. */
function emptyQuery() {
	const query: Record<string, unknown> = {
		from() {
			return query;
		},
		innerJoin() {
			return query;
		},
		leftJoin() {
			return query;
		},
		where() {
			return query;
		},
		orderBy() {
			return query;
		},
		groupBy() {
			return query;
		},
		limit() {
			return Promise.resolve([]);
		},
		// biome-ignore lint/suspicious/noThenProperty: Drizzle queries are thenable.
		then(
			onFulfilled: (rows: unknown[]) => unknown,
			onRejected?: (err: unknown) => unknown,
		) {
			return Promise.resolve([]).then(onFulfilled, onRejected);
		},
	};
	return query;
}

function showCandidate(tmdbId: number) {
	return {
		tmdbId,
		title: `Show ${tmdbId}`,
		posterPath: null,
		backdropPath: null,
		year: 2000 + (tmdbId % 20),
		genreIds: [tmdbId],
		originalLanguage: "en",
		popularity: 45,
	};
}

mock.module("@still/db", () => ({
	...realDb,
	db: {
		select: () => emptyQuery(),
		selectDistinct: () => emptyQuery(),
	},
}));

mock.module("./taste-logged-tv-shows", () => ({
	...realLoggedShows,
	fetchLoggedTvShowIds: async () =>
		gate.kind === "few-shows"
			? [101, 102, 103]
			: Array.from({ length: 10 }, (_, index) => index + 1),
}));

mock.module("./taste-stratified-candidates-tv", () => ({
	...realStratified,
	fetchStratifiedTvCandidates: async () => {
		if (gate.kind === "thin-pool") {
			return [2001, 2002, 2003, 2004].map(showCandidate);
		}
		if (gate.kind === "ready") {
			return [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008].map(
				showCandidate,
			);
		}
		return [];
	},
}));

mock.module("./tmdb", () => ({
	...realTmdb,
	tmdbApi: {
		...realTmdb.tmdbApi,
		tvVideos: async () => null,
		tvImages: async () => null,
	},
}));

mock.module("./listing-community-stats-cache", () => ({
	...realCommunity,
	fetchCachedListingCommunityStats: async () => null,
}));

const { buildTasteMatchedDiscoveryForTv, stampTvTastePayload } = await import(
	"./taste-matched-discovery-tv"
);

afterAll(() => {
	mock.module("@still/db", () => realDb);
	mock.module("./taste-logged-tv-shows", () => realLoggedShows);
	mock.module("./taste-stratified-candidates-tv", () => realStratified);
	mock.module("./tmdb", () => realTmdb);
	mock.module("./listing-community-stats-cache", () => realCommunity);
});

const serveMeta = {
	socialCount: 0,
	soloCount: 6,
	neighborCount: 0,
	nicheBoostApplied: false,
	dismissCount: 0,
};

describe("toTasteMatchedDiscoveryPayload", () => {
	test("copies each MMR survivor score and omits the series gate", () => {
		const scored = [1, 2, 3, 4, 5, 6].map((tmdbId) => ({
			row: {
				tmdbId,
				title: `Film ${tmdbId}`,
				posterPath: null,
				year: 1990 + tmdbId,
			},
			score: 100 - tmdbId,
			genreIds: [tmdbId],
			year: 1990 + tmdbId,
		}));

		const payload = toTasteMatchedDiscoveryPayload({
			coldStart: false,
			genrePhrase: "drama",
			scored,
			meta: serveMeta,
		});

		expect(payload.coldStart).toBe(false);
		expect(payload).not.toHaveProperty("seriesGate");
		expect(payload.movies).toHaveLength(6);
		for (const movie of payload.movies) {
			const entry = scored.find((row) => row.row.tmdbId === movie.tmdbId);
			expect(movie.score).toBe(entry?.score);
		}
	});
});

describe("buildTasteMatchedDiscoveryForTv series gate", () => {
	test("few logged shows stay closed", async () => {
		gate.kind = "few-shows";
		expect(tvTasteIsColdStart(3)).toBe(true);

		const payload = await buildTasteMatchedDiscoveryForTv("patron-few");

		expect(payload.seriesGate).toBe("few-shows");
		expect(payload.coldStart).toBe(true);
		expect(payload.movies).toEqual([]);
	});

	test("a pool under six ranked shows is thin", async () => {
		gate.kind = "thin-pool";
		expect(tvTasteIsColdStart(10)).toBe(false);

		const payload = await buildTasteMatchedDiscoveryForTv("patron-thin");

		expect(payload.seriesGate).toBe("thin-pool");
		expect(payload.movies).toEqual([]);
	});

	test("a full ranked pool is ready", async () => {
		gate.kind = "ready";

		const payload = await buildTasteMatchedDiscoveryForTv("patron-ready");

		expect(payload.seriesGate).toBe("ready");
		expect(payload.coldStart).toBe(false);
		expect(payload.movies.length).toBeGreaterThanOrEqual(6);
		for (const movie of payload.movies) {
			expect(typeof movie.score).toBe("number");
			expect(movie.mediaKind).toBe("tv");
		}
	});
});

describe("stampTvTastePayload", () => {
	test("cold start has no titles", () => {
		expect(
			stampTvTastePayload({ coldStart: true, genrePhrase: null, movies: [] }),
		).toEqual({ coldStart: true, genrePhrase: null, movies: [] });
	});

	test("each title is marked tv", () => {
		const payload = stampTvTastePayload({
			coldStart: false,
			genrePhrase: "drama",
			movies: [
				{
					tmdbId: 1399,
					title: "Game of Thrones",
					posterPath: "/a.jpg",
					year: 2011,
				},
			],
		});
		expect(payload.movies[0]).toMatchObject({
			tmdbId: 1399,
			mediaKind: "tv",
		});
	});
});
