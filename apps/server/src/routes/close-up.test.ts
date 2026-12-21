import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

import type { TitleFacts } from "../lib/close-up/clues";
import * as puzzles from "../lib/close-up/puzzles";
import {
	createMemoryRedis,
	createRoundStore,
	type RoundStore,
} from "../lib/close-up/round-store";

const puzzle: puzzles.CloseUpPuzzle = {
	number: 1,
	medium: "movie",
	titleId: 1,
	title: "Secret Film",
	year: 2000,
	platforms: [],
	stillKey: "k3v9q2m7x1",
	stillRef: "/secret-path.jpg",
	stillWidth: 3840,
	focus: { x: 0.5, y: 0.5 },
	widths: [0.15, 0.25, 0.4, 0.6, 0.8],
	descriptions: ["v1", "v2", "v3", "v4", "v5"],
};

const DATE = "2027-01-11";
let store: RoundStore | null = null;

mock.module("../lib/close-up/puzzles", () => ({
	...puzzles,
	puzzleForDate: (date: string) => (date === DATE ? puzzle : null),
	puzzleForStill: (key: string) => (key === puzzle.stillKey ? puzzle : null),
}));
mock.module("../lib/close-up/round-store", () => ({
	createMemoryRedis,
	createRoundStore,
	closeUpRoundStore: async () => store,
}));
const loadTitleFacts = mock(
	async (_medium: string, id: number): Promise<TitleFacts | null> =>
		id === 404
			? null
			: {
					id,
					title: `Title ${id}`,
					year: 2000 + id,
					genres: null,
					people: null,
				},
);
mock.module("../lib/close-up/title-facts", () => ({ loadTitleFacts }));

const { closeUpRoute } = await import("./close-up");
const app = new Elysia({ aot: false }).use(closeUpRoute);

type Body = {
	status: string;
	code?: string;
	entries: { clues: { year: string } | null }[];
	views: { rect: unknown }[];
	answer: unknown;
};

async function read(res: Response): Promise<Body> {
	return (await res.json()) as Body;
}

let nextPlayer = 0;
let player = "";

const today = () =>
	app.handle(
		new Request(
			`http://local/api/close-up/today?date=${DATE}&player=${player}`,
		),
	);
const guess = (titleId: number | null) =>
	app.handle(
		new Request("http://local/api/close-up/guess", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ date: DATE, player, titleId }),
		}),
	);

describe("close-up routes", () => {
	beforeEach(() => {
		store = createRoundStore(createMemoryRedis());
		nextPlayer += 1;
		player = `t-player${String(nextPlayer).padStart(4, "0")}`;
	});

	test("a new round shows one view and leaks nothing", async () => {
		const res = await today();
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(text).not.toContain("Secret Film");
		expect(text).not.toContain("secret-path");
		const body = JSON.parse(text);
		expect(body.views).toHaveLength(1);
		expect(body.answer).toBeNull();
		expect(body.stillUrl).toBe("/api/close-up/still/k3v9q2m7x1");
	});

	test("a wrong guess gives clues and the next view only", async () => {
		const body = await read(await guess(5));
		expect(body.views).toHaveLength(2);
		expect(body.entries[0]?.clues?.year).toBe("earlier");
		expect(body.answer).toBeNull();
	});

	test("a reload resumes the round", async () => {
		await guess(null);
		expect((await read(await today())).entries).toHaveLength(1);
	});

	test("the right guess ends the round and shows the answer", async () => {
		const body = await read(await guess(1));
		expect(body.status).toBe("won");
		expect(body.answer).toMatchObject({
			id: 1,
			title: "Secret Film",
			href: "/movies/1",
		});
		expect(body.views.at(-1)?.rect).toEqual({ x: 0, y: 0, size: 1 });
	});

	test("the same title twice costs nothing", async () => {
		await guess(5);
		const res = await guess(5);
		expect(res.status).toBe(409);
		expect((await read(res)).code).toBe("ALREADY_GUESSED");
		expect((await read(await today())).entries).toHaveLength(1);
	});

	test("a title that cannot be loaded costs nothing", async () => {
		expect((await guess(404)).status).toBe(503);
		expect((await read(await today())).entries).toHaveLength(0);
	});

	test("a sixth try is refused", async () => {
		for (let i = 0; i < 5; i += 1) await guess(null);
		const res = await guess(null);
		expect(res.status).toBe(409);
		expect((await read(res)).code).toBe("ROUND_OVER");
	});

	test("two guesses at once never use more tries than were accepted", async () => {
		const results = await Promise.all([guess(5), guess(6)]);
		const accepted = results.filter((r) => r.status === 200).length;
		expect((await read(await today())).entries).toHaveLength(accepted);
	});

	test("says when there is no puzzle or nowhere to save", async () => {
		const other = await app.handle(
			new Request(
				`http://local/api/close-up/today?date=2027-02-01&player=${player}`,
			),
		);
		expect(other.status).toBe(404);
		store = null;
		expect((await today()).status).toBe(503);
	});
});
