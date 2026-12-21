import { describe, expect, test } from "bun:test";

import {
	factsFromGame,
	factsFromMovie,
	factsFromTv,
	withDeadline,
} from "./title-facts";

describe("title facts", () => {
	test("a film uses its directors and first ten cast", () => {
		const facts = factsFromMovie({
			id: 5,
			title: "Film",
			release_date: "1999-03-01",
			genres: [{ id: 18, name: "Drama" }],
			credits: {
				crew: [
					{ id: 1, name: "Dee Rector", job: "Director" },
					{ id: 2, name: "Pro Ducer", job: "Producer" },
				],
				cast: Array.from({ length: 12 }, (_, i) => ({
					id: 100 + i,
					name: `Actor ${i}`,
				})),
			},
		});
		expect(facts.year).toBe(1999);
		expect(facts.genres).toEqual([{ id: "18", name: "Drama" }]);
		expect(facts.people).toHaveLength(11);
		expect(facts.people?.[0]).toEqual({ id: "1", name: "Dee Rector" });
	});

	test("a show uses its creators", () => {
		const facts = factsFromTv({
			id: 6,
			name: "Show",
			first_air_date: "",
			created_by: [{ id: 3, name: "Cree Ator" }],
		});
		expect(facts.title).toBe("Show");
		expect(facts.year).toBeNull();
		expect(facts.genres).toBeNull();
		expect(facts.people).toEqual([{ id: "3", name: "Cree Ator" }]);
	});

	test("someone who directs and acts is listed once", () => {
		const facts = factsFromMovie({
			id: 5,
			title: "Film",
			credits: {
				crew: [{ id: 1, name: "Both", job: "Director" }],
				cast: [{ id: 1, name: "Both" }],
			},
		});
		expect(facts.people).toEqual([{ id: "1", name: "Both" }]);
	});

	test("a game uses developers and publishers only", () => {
		const facts = factsFromGame({
			id: 7,
			name: "Game",
			first_release_date: 1_600_300_800,
			genres: [{ id: 12, name: "RPG" }],
			involved_companies: [
				{ company: { id: 1, name: "Dev" }, developer: true },
				{ company: { id: 2, name: "Porter" } },
				{ company: { id: 3, name: "Pub" }, publisher: true },
			],
		});
		expect(facts.year).toBe(2020);
		expect(facts.people).toEqual([
			{ id: "1", name: "Dev" },
			{ id: "3", name: "Pub" },
		]);
	});
});

describe("withDeadline", () => {
	test("passes a quick answer through", async () => {
		expect(await withDeadline(Promise.resolve("ok"), 1000)).toBe("ok");
	});

	test("gives up on a lookup that hangs", async () => {
		const hangs = new Promise<string>(() => {});
		await expect(withDeadline(hangs, 5)).rejects.toThrow("timed out");
	});
});
