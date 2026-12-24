import { describe, expect, test } from "bun:test";

import { createKnownWorkFiller, pickKnownWork } from "./people-known-work";
import type { PeopleSearchRow } from "./people-search-row";
import type { TmdbPersonDetail } from "./tmdb";

const POSTER = "https://image.tmdb.org/t/p/w185";

function person(overrides: object): TmdbPersonDetail {
	return {
		id: 1,
		name: "Someone",
		known_for_department: "Acting",
		movie_credits: { cast: [], crew: [] },
		tv_credits: { cast: [], crew: [] },
		...overrides,
	} as unknown as TmdbPersonDetail;
}

function row(id: number, overrides: Partial<PeopleSearchRow> = {}) {
	return {
		id,
		name: `Person ${id}`,
		profileUrl: null,
		knownForDepartment: null,
		knownForTitles: [],
		...overrides,
	} satisfies PeopleSearchRow;
}

describe("pickKnownWork", () => {
	test("leads an actor with their biggest parts, not talk shows", () => {
		const work = pickKnownWork(
			person({
				movie_credits: {
					cast: [
						{
							id: 1,
							title: "Cameo",
							vote_count: 900,
							order: 30,
							poster_path: "/c",
						},
						{
							id: 2,
							title: "Lead",
							vote_count: 800,
							order: 0,
							poster_path: "/l",
						},
					],
					crew: [],
				},
				tv_credits: {
					cast: [
						{
							id: 3,
							name: "Chat Show",
							character: "Self",
							vote_count: 5000,
							poster_path: "/t",
						},
					],
					crew: [],
				},
			}),
		);
		expect(work.knownForTitles).toEqual(["Lead", "Cameo"]);
		expect(work.knownForPosterUrls).toEqual([`${POSTER}/l`, `${POSTER}/c`]);
		expect(work.knownForDepartment).toBe("Acting");
	});

	test("leads a director with what they directed, once per title", () => {
		const work = pickKnownWork(
			person({
				known_for_department: "Directing",
				movie_credits: {
					cast: [
						{
							id: 9,
							title: "Acted In",
							vote_count: 9999,
							order: 0,
							poster_path: "/a",
						},
					],
					crew: [
						{
							id: 1,
							title: "Film",
							job: "Director",
							vote_count: 100,
							poster_path: "/f",
						},
						{
							id: 1,
							title: "Film",
							job: "Writer",
							vote_count: 100,
							poster_path: "/f",
						},
						{
							id: 2,
							title: "Other",
							job: "Director",
							vote_count: 90,
							poster_path: "/o",
						},
					],
				},
			}),
		);
		expect(work.knownForTitles).toEqual(["Film", "Other"]);
	});

	test("leaves out adult titles", () => {
		const work = pickKnownWork(
			person({
				movie_credits: {
					cast: [
						{
							id: 1,
							title: "X",
							adult: true,
							vote_count: 5,
							order: 0,
							poster_path: "/x",
						},
					],
					crew: [],
				},
			}),
		);
		expect(work.knownForTitles).toEqual([]);
	});
});

describe("createKnownWorkFiller", () => {
	const detail = person({
		movie_credits: {
			cast: [
				{ id: 2, title: "Lead", vote_count: 8, order: 0, poster_path: "/l" },
			],
			crew: [],
		},
	});

	test("looks up only people without posters, and only once", async () => {
		const asked: number[] = [];
		const fill = createKnownWorkFiller(async (id) => {
			asked.push(id);
			return detail;
		});
		const known = row(1, { knownForPosterUrls: ["kept"] });
		const rows = await fill([known, row(2)], {});
		await fill([row(2)], {});
		expect(asked).toEqual([2]);
		expect(rows[0]).toEqual(known);
		expect(rows[1]?.knownForPosterUrls).toEqual([`${POSTER}/l`]);
	});

	test("a failed lookup keeps the person", async () => {
		const fill = createKnownWorkFiller(async () => {
			throw new Error("offline");
		});
		expect(await fill([row(2)], {})).toEqual([row(2)]);
	});

	test("stops waiting for a slow lookup", async () => {
		const fill = createKnownWorkFiller(() => new Promise(() => {}), 5);
		expect(await fill([row(2)], {})).toEqual([row(2)]);
	});
});
