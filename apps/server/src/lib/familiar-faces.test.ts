import { describe, expect, it } from "bun:test";

import { compactPersonWork, matchFamiliarFaces } from "./familiar-faces";

describe("compactPersonWork", () => {
	it("keeps acting and directing, and drops talk-show appearances", () => {
		const work = compactPersonWork({
			movie_credits: {
				cast: [
					{ id: 1, character: "Paul" },
					{ id: 2, character: "Himself" },
				],
				crew: [
					{ id: 3, job: "Director" },
					{ id: 4, job: "Thanks" },
				],
			},
			tv_credits: {
				cast: [
					{ id: 10, character: "Self - Guest" },
					{ id: 11, character: "Elio" },
				],
				crew: [],
			},
		});

		expect(work).toEqual({ movies: [1, 3], tv: [11] });
	});
});

describe("matchFamiliarFaces", () => {
	const people = [
		{ id: 100, name: "Ana", role: "Lead", profilePath: null },
		{ id: 200, name: "Ben", role: "Rival", profilePath: null },
		{ id: 300, name: "Cy", role: "Extra", profilePath: null },
	];
	const work = new Map([
		[100, { movies: [1, 2, 99], tv: [] }],
		[200, { movies: [1, 2, 3], tv: [7] }],
		[300, { movies: [50], tv: [] }],
	]);

	it("lists people by how much of their work is in the diary", () => {
		const faces = matchFamiliarFaces({
			people,
			work,
			seen: { movies: new Set([1, 2, 3]), tv: new Set([7]) },
			current: { kind: "movie", tmdbId: 99 },
		});

		expect(faces.map((f) => [f.id, f.count])).toEqual([
			[200, 4],
			[100, 2],
		]);
	});

	it("never counts the title you are looking at", () => {
		const faces = matchFamiliarFaces({
			people,
			work,
			seen: { movies: new Set([99]), tv: new Set() },
			current: { kind: "movie", tmdbId: 99 },
		});

		expect(faces).toEqual([]);
	});

	it("does not mix up a film and a show that share an id", () => {
		const faces = matchFamiliarFaces({
			people,
			work,
			seen: { movies: new Set([7]), tv: new Set([1]) },
			current: { kind: "tv", tmdbId: 5 },
		});

		expect(faces).toEqual([]);
	});
});
