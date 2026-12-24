import { describe, expect, test } from "bun:test";
import { curatedFranchisesFor } from "./franchise-curated-orders";
import {
	buildFranchiseGroup,
	type FranchiseCandidate,
	type FranchiseEntry,
	releaseOrderKeys,
	selectFranchiseCandidates,
} from "./franchise-groups";
import { franchiseCandidatesFromBindings } from "./franchise-wikidata";

function entry(
	tmdbId: number,
	date: string | null,
	kind: "movie" | "tv" = "movie",
): FranchiseEntry {
	return { kind, tmdbId, title: `T${tmdbId}`, posterPath: null, date };
}

function candidate(
	id: string,
	source: FranchiseCandidate["source"],
	memberKeys: string[],
	name = id,
): FranchiseCandidate {
	return { id, name, source, memberKeys };
}

describe("selectFranchiseCandidates", () => {
	test("drops groups without the current title or with one member", () => {
		const picked = selectFranchiseCandidates(
			[
				candidate("a", "tmdb", ["movie:1"]),
				candidate("b", "wikidata", ["movie:2", "movie:3"]),
				candidate("c", "wikidata", ["movie:1", "movie:4"]),
			],
			"movie:1",
		);
		expect(picked.map((c) => c.id)).toEqual(["c"]);
	});

	test("dedupes same members and same normalized name, higher priority wins", () => {
		const picked = selectFranchiseCandidates(
			[
				candidate(
					"tmdb",
					"tmdb",
					["movie:1", "movie:2"],
					"The Avengers Collection",
				),
				candidate("wd-same", "wikidata", ["movie:2", "movie:1"], "Other"),
				candidate(
					"wd-name",
					"wikidata",
					["movie:1", "movie:2", "movie:3"],
					"Avengers",
				),
			],
			"movie:1",
		);
		expect(picked.map((c) => c.id)).toEqual(["tmdb"]);
	});

	test("keeps smallest and largest Wikidata groups, skips oversized", () => {
		const keys = (n: number) =>
			Array.from({ length: n }, (_, i) => `movie:${i + 1}`);
		const picked = selectFranchiseCandidates(
			[
				candidate("mid", "wikidata", keys(11)),
				candidate("big", "wikidata", keys(49)),
				candidate("small", "wikidata", keys(6)),
				candidate("huge", "wikidata", keys(80)),
			],
			"movie:1",
		);
		expect(picked.map((c) => c.id)).toEqual(["small", "big"]);
	});
});

describe("releaseOrderKeys", () => {
	test("sorts by date with undated entries last", () => {
		expect(
			releaseOrderKeys([
				entry(3, null),
				entry(2, "2005-05-15"),
				entry(1, "1999-05-19"),
			]),
		).toEqual(["movie:1", "movie:2", "movie:3"]);
	});
});

describe("buildFranchiseGroup", () => {
	const entries = new Map(
		[
			entry(11, "1977-05-25"),
			entry(1893, "1999-05-19"),
			entry(1894, "2002-05-16"),
		].map((e) => [`movie:${e.tmdbId}`, e]),
	);

	test("adds saga order only when fully numbered and different", () => {
		const group = buildFranchiseGroup(
			{
				...candidate("wd", "wikidata", [
					"movie:11",
					"movie:1893",
					"movie:1894",
				]),
				ordinals: new Map([
					["movie:11", 4],
					["movie:1893", 1],
					["movie:1894", 2],
				]),
			},
			entries,
		);
		expect(group?.orders.map((o) => o.kind)).toEqual(["release", "saga"]);
		expect(group?.orders[1]?.keys).toEqual([
			"movie:1893",
			"movie:1894",
			"movie:11",
		]);
	});

	test("skips saga order equal to release order", () => {
		const group = buildFranchiseGroup(
			{
				...candidate("wd", "wikidata", ["movie:11", "movie:1893"]),
				ordinals: new Map([
					["movie:11", 1],
					["movie:1893", 2],
				]),
			},
			entries,
		);
		expect(group?.orders.map((o) => o.kind)).toEqual(["release"]);
	});

	test("filters curated orders to known entries and drops thin groups", () => {
		const group = buildFranchiseGroup(
			{
				...candidate("c", "curated", ["movie:1893", "movie:11", "movie:999"]),
				curatedOrders: [
					{
						kind: "chronological",
						note: "n",
						keys: ["movie:1893", "movie:999", "movie:11"],
					},
				],
			},
			entries,
		);
		expect(group?.entries).toHaveLength(2);
		expect(group?.orders[1]).toEqual({
			kind: "chronological",
			note: "n",
			keys: ["movie:1893", "movie:11"],
		});
		expect(
			buildFranchiseGroup(
				candidate("x", "tmdb", ["movie:11", "movie:999"]),
				entries,
			),
		).toBeNull();
	});
});

describe("franchiseCandidatesFromBindings", () => {
	test("folds rows per group with series ordinals", () => {
		const v = (value: string) => ({ value });
		const groups = franchiseCandidatesFromBindings([
			{
				group: v("http://www.wikidata.org/entity/Q1"),
				groupLabel: v("Saga"),
				type: v("series"),
				mMovie: v("1893"),
				ord: v("1"),
			},
			{
				group: v("http://www.wikidata.org/entity/Q1"),
				groupLabel: v("Saga"),
				type: v("series"),
				mMovie: v("11"),
				ord: v("4"),
			},
			{
				group: v("http://www.wikidata.org/entity/Q2"),
				groupLabel: v("Franchise"),
				type: v("franchise"),
				mTv: v("1396"),
			},
		]);
		expect(groups).toHaveLength(2);
		expect(groups[0]?.id).toBe("wd:Q1");
		expect(groups[0]?.ordinals?.get("movie:11")).toBe(4);
		expect(groups[1]?.memberKeys).toEqual(["tv:1396"]);
	});
});

describe("curated franchises", () => {
	test("finds Star Wars from The Mandalorian", () => {
		expect(curatedFranchisesFor("tv:82856").map((f) => f.id)).toEqual([
			"star-wars",
		]);
	});
});
