# Close-up Trial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An unlisted page at `/close-up` where about 10 people play one picture-guessing puzzle a day for five days, so we learn whether they come back by themselves.

**Architecture:** Five puzzles live in a server-only file. Three Elysia routes return the player's round, record a guess or skip, and pass the still through under a random name. Rounds are kept in Upstash Redis for 30 days; there is no migration. The web page shows the unchanged still and zooms with a CSS transform, so a wrong guess plays as one camera move.

**Tech Stack:** Bun, Elysia, Upstash Redis, TMDb and IGDB, Next.js App Router, `@ui-sdk/react` (Combobox, Button), Tailwind, `bun:test`.

**Spec:** [`docs/superpowers/specs/2026-12-18-close-up-daily-game-design.md`](../specs/2026-12-18-close-up-daily-game-design.md), sections 1 to 6.

---

## Read before starting

1. **Image terms are a gate for inviting people, not for building.** TMDb forbids derivatives of its images and commercial use without a written agreement. IGDB asks commercial products for a partnership. Task 10 must be done before anyone outside the team gets a link.
2. **Work in the current checkout, not a new worktree.** It holds over 300 uncommitted changed files, and this plan uses two helpers that are not committed yet: `lib/local-day.ts` and `lib/waitlist-input.ts`. A worktree made from the last commit would not have them.
3. **Do not commit unless the user asks.** `server/app.ts` and `routes/games.ts` already hold the user's own uncommitted edits. Never revert, stash or reformat them.
4. **Format only the files you made:** `bunx biome check --write <file> <file>`. Never pass a folder or a glob.
5. **Spoiler:** Task 8 names the answers.

## Files

| File | Job |
|---|---|
| `apps/server/src/lib/close-up/clues.ts` | Compare a guess with the answer |
| `apps/server/src/lib/close-up/round.ts` | Tries, round state, view positions, date check |
| `apps/server/src/lib/close-up/puzzles.ts` | The five puzzles and their checks |
| `apps/server/src/lib/close-up/title-facts.ts` | Load year, genres and people for a title |
| `apps/server/src/lib/close-up/round-store.ts` | Save rounds, one guess at a time |
| `apps/server/src/lib/close-up/report.ts` | Count results per day |
| `apps/server/src/routes/close-up.ts` | The three routes |
| `apps/server/scripts/close-up-picker.ts` | Page for choosing stills and focus points |
| `apps/server/scripts/close-up-links.ts` | Make the 10 tester links |
| `apps/server/scripts/close-up-report.ts` | Print the counts |
| `apps/web/src/lib/close-up.ts` | Types, requests, player id, clue and share text |
| `apps/web/src/components/close-up/*.tsx` | Still, guess field, guesses, result, game |
| `apps/web/src/app/(app)/close-up/page.tsx` | The unlisted page |
| `apps/server/src/server/app.ts` | Modify: register the route |
| `apps/server/src/routes/games.ts` | Modify: export `postIgdb` |

---

### Task 1: Clue comparison

**Files:**
- Create: `apps/server/src/lib/close-up/clues.ts`
- Test: `apps/server/src/lib/close-up/clues.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import { compareGuess, type TitleFacts } from "./clues";

const answer: TitleFacts = {
	id: 1,
	title: "Answer",
	year: 1999,
	genres: [
		{ id: "18", name: "Drama" },
		{ id: "80", name: "Crime" },
	],
	people: [{ id: "7", name: "Ana Example" }],
};

function guess(over: Partial<TitleFacts>): TitleFacts {
	return { ...answer, id: 2, title: "Guess", ...over };
}

describe("compareGuess", () => {
	test("says whether the answer is earlier, later or from the same year", () => {
		expect(compareGuess(guess({ year: 2005 }), answer).year).toBe("earlier");
		expect(compareGuess(guess({ year: 1990 }), answer).year).toBe("later");
		expect(compareGuess(guess({ year: 1999 }), answer).year).toBe("same");
	});

	test("names only what both titles share", () => {
		const clues = compareGuess(
			guess({
				genres: [
					{ id: "80", name: "Crime" },
					{ id: "35", name: "Comedy" },
				],
			}),
			answer,
		);
		expect(clues.genres).toEqual({ kind: "shared", names: ["Crime"] });
		expect(clues.people).toEqual({ kind: "shared", names: ["Ana Example"] });
	});

	test("two people with the same name are not a match", () => {
		const clues = compareGuess(
			guess({ people: [{ id: "8", name: "Ana Example" }] }),
			answer,
		);
		expect(clues.people).toEqual({ kind: "none" });
	});

	test("a missing fact is unknown, never 'no match'", () => {
		const clues = compareGuess(
			guess({ year: null, genres: [], people: null }),
			answer,
		);
		expect(clues).toEqual({
			year: "unknown",
			genres: { kind: "unknown" },
			people: { kind: "unknown" },
		});
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/clues.test.ts`
Expected: FAIL, cannot find module `./clues`.

- [ ] **Step 3: Write the code**

```ts
export type CloseUpMedium = "movie" | "tv" | "game";

export type NamedFact = { id: string; name: string };

/** What a clue can be based on. `null` means the catalogue did not say. */
export type TitleFacts = {
	id: number;
	title: string;
	year: number | null;
	genres: NamedFact[] | null;
	/** Director, creator and top cast; developer and publisher for games. */
	people: NamedFact[] | null;
};

export type SharedClue =
	| { kind: "unknown" }
	| { kind: "none" }
	| { kind: "shared"; names: string[] };

/** `earlier` means the answer came out before the guess. */
export type YearClue = "unknown" | "same" | "earlier" | "later";

export type Clues = { year: YearClue; genres: SharedClue; people: SharedClue };

function compareYear(guess: number | null, answer: number | null): YearClue {
	if (guess == null || answer == null) return "unknown";
	if (guess === answer) return "same";
	return answer < guess ? "earlier" : "later";
}

function compareFacts(
	guess: NamedFact[] | null,
	answer: NamedFact[] | null,
): SharedClue {
	if (!guess?.length || !answer?.length) return { kind: "unknown" };
	const guessIds = new Set(guess.map((fact) => fact.id));
	const names = answer
		.filter((fact) => guessIds.has(fact.id))
		.map((fact) => fact.name);
	return names.length > 0 ? { kind: "shared", names } : { kind: "none" };
}

export function compareGuess(guess: TitleFacts, answer: TitleFacts): Clues {
	return {
		year: compareYear(guess.year, answer.year),
		genres: compareFacts(guess.genres, answer.genres),
		people: compareFacts(guess.people, answer.people),
	};
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/clues.test.ts`
Expected: 4 pass.

---

### Task 2: Round rules

**Files:**
- Create: `apps/server/src/lib/close-up/round.ts`
- Test: `apps/server/src/lib/close-up/round.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import {
	addEntry,
	EMPTY_ROUND,
	hasGuessed,
	isDateSomewhere,
	type Round,
	type RoundEntry,
	roundStatus,
	viewRect,
} from "./round";

const skip: RoundEntry = { kind: "skip" };
const right: RoundEntry = {
	kind: "guess",
	titleId: 1,
	title: "Answer",
	correct: true,
	clues: null,
};

function play(...entries: RoundEntry[]): Round {
	return entries.reduce(addEntry, EMPTY_ROUND);
}

describe("round", () => {
	test("is lost after five tries and won on a right guess", () => {
		expect(roundStatus(play(skip, skip, skip, skip))).toBe("playing");
		expect(roundStatus(play(skip, skip, skip, skip, skip))).toBe("lost");
		expect(roundStatus(play(skip, skip, skip, skip, right))).toBe("won");
	});

	test("ignores anything after the round is over", () => {
		const won = play(right);
		expect(addEntry(won, skip)).toBe(won);
	});

	test("knows which titles were already guessed", () => {
		expect(hasGuessed(play(right), 1)).toBe(true);
		expect(hasGuessed(play(skip), 1)).toBe(false);
	});
});

describe("viewRect", () => {
	test("centres on the focus point", () => {
		const rect = viewRect({ x: 0.5, y: 0.5 }, 0.2);
		expect(rect.x).toBeCloseTo(0.4);
		expect(rect.y).toBeCloseTo(0.4);
		expect(rect.size).toBe(0.2);
	});

	test("shifts to stay inside the picture", () => {
		expect(viewRect({ x: 0, y: 1 }, 0.2)).toEqual({ x: 0, y: 0.8, size: 0.2 });
	});
});

describe("isDateSomewhere", () => {
	const noon = Date.parse("2027-01-11T12:30:00Z");

	test("accepts today and tomorrow when the far east is already there", () => {
		expect(isDateSomewhere("2027-01-11", noon)).toBe(true);
		expect(isDateSomewhere("2027-01-12", noon)).toBe(true);
	});

	test("refuses dates that are over or not begun anywhere", () => {
		expect(isDateSomewhere("2027-01-10", noon)).toBe(false);
		expect(isDateSomewhere("2027-01-13", noon)).toBe(false);
	});

	test("keeps yesterday open until the far west finishes it", () => {
		const morning = Date.parse("2027-01-11T11:30:00Z");
		expect(isDateSomewhere("2027-01-10", morning)).toBe(true);
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/round.test.ts`
Expected: FAIL, cannot find module `./round`.

- [ ] **Step 3: Write the code**

```ts
import type { Clues } from "./clues";

export const MAX_TRIES = 5;

export type RoundEntry =
	| { kind: "skip" }
	| {
			kind: "guess";
			titleId: number;
			title: string;
			correct: boolean;
			/** Null on the right answer. */
			clues: Clues | null;
	  };

export type Round = { entries: RoundEntry[] };
export type RoundStatus = "playing" | "won" | "lost";

export const EMPTY_ROUND: Round = { entries: [] };

export function roundStatus(round: Round): RoundStatus {
	if (round.entries.some((e) => e.kind === "guess" && e.correct)) return "won";
	return round.entries.length >= MAX_TRIES ? "lost" : "playing";
}

export function addEntry(round: Round, entry: RoundEntry): Round {
	if (roundStatus(round) !== "playing") return round;
	return { entries: [...round.entries, entry] };
}

export function hasGuessed(round: Round, titleId: number): boolean {
	return round.entries.some(
		(e) => e.kind === "guess" && e.titleId === titleId,
	);
}

/** Fractions of the still, 0 to 1. Width and height share `size` because both are 16:9. */
export type ViewRect = { x: number; y: number; size: number };
export type FocusPoint = { x: number; y: number };

export const FULL_VIEW: ViewRect = { x: 0, y: 0, size: 1 };

export function viewRect(focus: FocusPoint, size: number): ViewRect {
	const place = (centre: number) =>
		Math.min(Math.max(centre - size / 2, 0), 1 - size);
	return { x: place(focus.x), y: place(focus.y), size };
}

const HOUR_MS = 60 * 60_000;
/** The last place on Earth to finish a day, and the first to start one. */
const FURTHEST_WEST_HOURS = -12;
const FURTHEST_EAST_HOURS = 14;

function dateAtOffset(now: number, hours: number): string {
	return new Date(now + hours * HOUR_MS).toISOString().slice(0, 10);
}

/** True while `date` (`YYYY-MM-DD`) is today in at least one time zone. */
export function isDateSomewhere(date: string, now: number): boolean {
	return (
		date >= dateAtOffset(now, FURTHEST_WEST_HOURS) &&
		date <= dateAtOffset(now, FURTHEST_EAST_HOURS)
	);
}

/** True once `date` has begun in at least one time zone. */
export function hasDateBegun(date: string, now: number): boolean {
	return date <= dateAtOffset(now, FURTHEST_EAST_HOURS);
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/round.test.ts`
Expected: 8 pass.

---

### Task 3: Puzzle file and its checks

The list starts empty. Task 8 fills it, and the checks below then run on the real puzzles.

**Files:**
- Create: `apps/server/src/lib/close-up/puzzles.ts`
- Test: `apps/server/src/lib/close-up/puzzles.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import {
	type CloseUpPuzzle,
	closeUpPuzzles,
	puzzleProblems,
	stillSourceUrl,
} from "./puzzles";

const good: CloseUpPuzzle = {
	number: 1,
	medium: "movie",
	titleId: 1,
	title: "Example",
	year: 2000,
	platforms: [],
	stillKey: "k3v9q2m7x1",
	stillRef: "/abc.jpg",
	stillWidth: 3840,
	focus: { x: 0.5, y: 0.5 },
	widths: [0.15, 0.25, 0.4, 0.6, 0.8],
	descriptions: ["A red shape.", "A door.", "A room.", "Two people.", "A hall."],
};

describe("puzzleProblems", () => {
	test("accepts a valid puzzle", () => {
		expect(puzzleProblems(good)).toEqual([]);
	});

	test("refuses a first view with too few real pixels", () => {
		expect(puzzleProblems({ ...good, stillWidth: 1920 })).toEqual([
			"first view is under 480 pixels",
		]);
	});

	test("refuses widths that do not grow", () => {
		expect(
			puzzleProblems({ ...good, widths: [0.2, 0.2, 0.4, 0.6, 0.8] }),
		).toEqual(["every view must be wider than the last"]);
	});

	test("refuses a description that names the title", () => {
		expect(
			puzzleProblems({
				...good,
				descriptions: ["The Example sign.", "b", "c", "d", "e"],
			}),
		).toEqual(["a description names the title"]);
	});
});

describe("closeUpPuzzles", () => {
	test("every real puzzle passes the checks", () => {
		for (const puzzle of closeUpPuzzles()) {
			expect({ n: puzzle.number, problems: puzzleProblems(puzzle) }).toEqual({
				n: puzzle.number,
				problems: [],
			});
		}
	});

	test("real puzzles have different still names", () => {
		const keys = closeUpPuzzles().map((p) => p.stillKey);
		expect(new Set(keys).size).toBe(keys.length);
	});
});

describe("stillSourceUrl", () => {
	test("points at the original image for each source", () => {
		expect(stillSourceUrl(good)).toBe(
			"https://image.tmdb.org/t/p/original/abc.jpg",
		);
		expect(
			stillSourceUrl({ ...good, medium: "game", stillRef: "sc123" }),
		).toBe("https://images.igdb.com/igdb/image/upload/t_original/sc123.jpg");
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/puzzles.test.ts`
Expected: FAIL, cannot find module `./puzzles`.

- [ ] **Step 3: Write the code**

```ts
import { addDays } from "../local-day";
import type { CloseUpMedium } from "./clues";
import { type FocusPoint, hasDateBegun, isDateSomewhere } from "./round";

type Five<T> = [T, T, T, T, T];

/** Server only. Never return a whole puzzle from a route: it holds the answer. */
export type CloseUpPuzzle = {
	number: number;
	medium: CloseUpMedium;
	titleId: number;
	title: string;
	year: number | null;
	/** Games only, for the log sheet. Empty for films and shows. */
	platforms: string[];
	/** Random name in the public still address. */
	stillKey: string;
	/** TMDb file path (`/abc.jpg`) or IGDB image id. */
	stillRef: string;
	stillWidth: number;
	focus: FocusPoint;
	/** Share of the still's width for views 1 to 5. */
	widths: Five<number>;
	descriptions: Five<string>;
};

/** Day one. Change it here when the real date is agreed. */
const DEFAULT_TRIAL_START = "2027-01-11";
const MIN_FIRST_VIEW_PIXELS = 480;

const PUZZLES: readonly CloseUpPuzzle[] = [];

export function closeUpPuzzles(): readonly CloseUpPuzzle[] {
	return PUZZLES;
}

/** `CLOSE_UP_TRIAL_START` in `apps/server/.env` moves day one for local testing. */
export function trialStart(): string {
	const override = process.env.CLOSE_UP_TRIAL_START?.trim() ?? "";
	return /^\d{4}-\d{2}-\d{2}$/.test(override) ? override : DEFAULT_TRIAL_START;
}

export function puzzleDate(puzzle: CloseUpPuzzle): string {
	return addDays(trialStart(), puzzle.number - 1);
}

export function puzzleForDate(date: string, now: number): CloseUpPuzzle | null {
	if (!isDateSomewhere(date, now)) return null;
	return closeUpPuzzles().find((p) => puzzleDate(p) === date) ?? null;
}

/** Only for a puzzle whose day has begun, so tomorrow's still cannot be opened early. */
export function puzzleForStill(
	stillKey: string,
	now: number,
): CloseUpPuzzle | null {
	const puzzle = closeUpPuzzles().find((p) => p.stillKey === stillKey);
	if (!puzzle || !hasDateBegun(puzzleDate(puzzle), now)) return null;
	return puzzle;
}

export function stillSourceUrl(puzzle: CloseUpPuzzle): string {
	return puzzle.medium === "game"
		? `https://images.igdb.com/igdb/image/upload/t_original/${puzzle.stillRef}.jpg`
		: `https://image.tmdb.org/t/p/original${puzzle.stillRef}`;
}

export function puzzleProblems(puzzle: CloseUpPuzzle): string[] {
	const problems: string[] = [];
	const { widths } = puzzle;
	if (widths[0] * puzzle.stillWidth < MIN_FIRST_VIEW_PIXELS) {
		problems.push("first view is under 480 pixels");
	}
	const grows = widths.every((w, i) => i === 0 || w > (widths[i - 1] ?? 1));
	if (!grows || widths[0] <= 0 || widths[4] >= 1) {
		problems.push("every view must be wider than the last");
	}
	const title = puzzle.title.toLowerCase();
	if (puzzle.descriptions.some((d) => d.toLowerCase().includes(title))) {
		problems.push("a description names the title");
	}
	return problems;
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/puzzles.test.ts`
Expected: 7 pass.

---

### Task 4: Title facts

**Files:**
- Modify: `apps/server/src/routes/games.ts` (the line `async function postIgdb(`)
- Create: `apps/server/src/lib/close-up/title-facts.ts`
- Test: `apps/server/src/lib/close-up/title-facts.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import { factsFromGame, factsFromMovie, factsFromTv } from "./title-facts";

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
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/title-facts.test.ts`
Expected: FAIL, cannot find module `./title-facts`.

- [ ] **Step 3: Export the IGDB helper**

In `apps/server/src/routes/games.ts`, add one word and change nothing else:

```ts
export async function postIgdb(path: string, body: string): Promise<unknown | null> {
```

- [ ] **Step 4: Write the code**

The catalogue clients are imported inside the loader, so the mapping tests need no environment variables.

```ts
import { cachedRead, cacheRedis } from "../redis-cache";
import type { CloseUpMedium, NamedFact, TitleFacts } from "./clues";

const CAST_LIMIT = 10;
const FACTS_TTL_SEC = 7 * 24 * 60 * 60;

type Named = { id: number; name: string };

type MovieInput = {
	id: number;
	title: string;
	release_date?: string | null;
	genres?: Named[];
	credits?: { cast: Named[]; crew: (Named & { job?: string })[] };
};

type TvInput = {
	id: number;
	name: string;
	first_air_date?: string | null;
	genres?: Named[];
	created_by?: Named[];
	credits?: { cast: Named[] };
};

type GameInput = {
	id: number;
	name: string;
	first_release_date?: number | null;
	version_parent?: number | null;
	genres?: Named[];
	involved_companies?: {
		company?: Named;
		developer?: boolean;
		publisher?: boolean;
	}[];
};

/** Unique by id. Null when there is nothing, so the clue says "Unknown". */
function facts(rows: readonly Named[] | undefined): NamedFact[] | null {
	const byId = new Map<string, NamedFact>();
	for (const row of rows ?? []) {
		const id = String(row.id);
		if (!byId.has(id)) byId.set(id, { id, name: row.name });
	}
	return byId.size > 0 ? [...byId.values()] : null;
}

function yearOf(date: string | null | undefined): number | null {
	const year = Number(date?.slice(0, 4));
	return Number.isInteger(year) && year > 0 ? year : null;
}

export function factsFromMovie(movie: MovieInput): TitleFacts {
	const directors = (movie.credits?.crew ?? []).filter(
		(person) => person.job === "Director",
	);
	const cast = (movie.credits?.cast ?? []).slice(0, CAST_LIMIT);
	return {
		id: movie.id,
		title: movie.title,
		year: yearOf(movie.release_date),
		genres: facts(movie.genres),
		people: facts([...directors, ...cast]),
	};
}

export function factsFromTv(show: TvInput): TitleFacts {
	const cast = (show.credits?.cast ?? []).slice(0, CAST_LIMIT);
	return {
		id: show.id,
		title: show.name,
		year: yearOf(show.first_air_date),
		genres: facts(show.genres),
		people: facts([...(show.created_by ?? []), ...cast]),
	};
}

export function factsFromGame(game: GameInput): TitleFacts {
	const makers = (game.involved_companies ?? []).flatMap((row) =>
		row.company && (row.developer || row.publisher) ? [row.company] : [],
	);
	return {
		id: game.id,
		title: game.name,
		year: game.first_release_date
			? new Date(game.first_release_date * 1000).getUTCFullYear()
			: null,
		genres: facts(game.genres),
		people: facts(makers),
	};
}

async function fetchGame(id: number): Promise<GameInput | null> {
	const { postIgdb } = await import("../../routes/games");
	const rows = (await postIgdb(
		"games",
		`fields name,first_release_date,version_parent,genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher; where id = ${id};`,
	)) as GameInput[] | null;
	return rows?.[0] ?? null;
}

async function fetchFacts(
	medium: CloseUpMedium,
	id: number,
): Promise<TitleFacts | null> {
	if (medium === "game") {
		const game = await fetchGame(id);
		if (!game) return null;
		// A special edition counts as its main game.
		const main = game.version_parent
			? await fetchGame(game.version_parent)
			: game;
		return main ? factsFromGame(main) : null;
	}
	const { tmdbApi } = await import("../tmdb");
	const options = { language: "en-US" };
	return medium === "movie"
		? factsFromMovie(await tmdbApi.movieDetail(id, options))
		: factsFromTv((await tmdbApi.tvDetail(id, options)) as TvInput);
}

/** Null when the title's details cannot be loaded. The caller must not use up a try. */
export async function loadTitleFacts(
	medium: CloseUpMedium,
	id: number,
): Promise<TitleFacts | null> {
	try {
		return await cachedRead(
			await cacheRedis(),
			`sense:close-up:facts:v1:${medium}:${id}`,
			FACTS_TTL_SEC,
			() => fetchFacts(medium, id),
		);
	} catch (error) {
		console.error("[close-up] title facts failed", { medium, id, error });
		return null;
	}
}
```

- [ ] **Step 5: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/title-facts.test.ts`
Expected: 4 pass.

---

### Task 5: Saving rounds

**Files:**
- Create: `apps/server/src/lib/close-up/round-store.ts`
- Test: `apps/server/src/lib/close-up/round-store.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import { addEntry, EMPTY_ROUND } from "./round";
import { createMemoryRedis, createRoundStore } from "./round-store";

const DATE = "2027-01-11";

describe("round store", () => {
	test("a new player has an empty round", async () => {
		const store = createRoundStore(createMemoryRedis());
		expect(await store.load(DATE, "t-aaaaaaaa")).toEqual(EMPTY_ROUND);
	});

	test("a saved round comes back, and the player is counted once", async () => {
		const store = createRoundStore(createMemoryRedis());
		const round = addEntry(EMPTY_ROUND, { kind: "skip" });
		await store.save(DATE, "t-aaaaaaaa", round);
		await store.save(DATE, "t-aaaaaaaa", round);
		expect(await store.load(DATE, "t-aaaaaaaa")).toEqual(round);
		expect(await store.players(DATE)).toEqual(["t-aaaaaaaa"]);
	});

	test("only one guess is handled at a time", async () => {
		const store = createRoundStore(createMemoryRedis());
		let release = () => {};
		const first = store.exclusively(DATE, "t-aaaaaaaa", async () => {
			await new Promise<void>((resolve) => {
				release = resolve;
			});
			return "first";
		});
		await Promise.resolve();
		expect(
			await store.exclusively(DATE, "t-aaaaaaaa", async () => "second"),
		).toBeNull();
		release();
		expect(await first).toBe("first");
		expect(
			await store.exclusively(DATE, "t-aaaaaaaa", async () => "third"),
		).toBe("third");
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/round-store.test.ts`
Expected: FAIL, cannot find module `./round-store`.

- [ ] **Step 3: Write the code**

```ts
import { EMPTY_ROUND, type Round } from "./round";

const KEEP_SEC = 30 * 24 * 60 * 60;
/** Longer than a slow catalogue lookup, short enough to clear after a crash. */
const LOCK_SEC = 30;

/** The slice of Upstash this needs. */
export type RoundRedis = {
	get: <T>(key: string) => Promise<T | null>;
	set: (
		key: string,
		value: unknown,
		opts: { ex: number; nx?: true },
	) => Promise<unknown>;
	del: (key: string) => Promise<unknown>;
	sadd: (key: string, member: string) => Promise<unknown>;
	smembers: (key: string) => Promise<string[]>;
	expire: (key: string, seconds: number) => Promise<unknown>;
};

export function createRoundStore(redis: RoundRedis) {
	const roundKey = (date: string, player: string) =>
		`sense:close-up:round:${date}:${player}`;
	const playersKey = (date: string) => `sense:close-up:players:${date}`;

	return {
		async load(date: string, player: string): Promise<Round> {
			return (await redis.get<Round>(roundKey(date, player))) ?? EMPTY_ROUND;
		},

		async save(date: string, player: string, round: Round): Promise<void> {
			await redis.set(roundKey(date, player), round, { ex: KEEP_SEC });
			await redis.sadd(playersKey(date), player);
			await redis.expire(playersKey(date), KEEP_SEC);
		},

		async players(date: string): Promise<string[]> {
			return redis.smembers(playersKey(date));
		},

		/** Runs `work`, or returns null when this player's last guess is still being handled. */
		async exclusively<T>(
			date: string,
			player: string,
			work: () => Promise<T>,
		): Promise<T | null> {
			const key = `${roundKey(date, player)}:lock`;
			const locked = await redis.set(key, "1", { ex: LOCK_SEC, nx: true });
			if (!locked) return null;
			try {
				return await work();
			} finally {
				await redis.del(key);
			}
		},
	};
}

export type RoundStore = ReturnType<typeof createRoundStore>;

/** For tests, and for local development without Upstash. Lost on restart. */
export function createMemoryRedis(): RoundRedis {
	const values = new Map<string, unknown>();
	const sets = new Map<string, Set<string>>();
	return {
		get: async <T>(key: string) => (values.get(key) as T | undefined) ?? null,
		set: async (key, value, opts) => {
			if (opts.nx && values.has(key)) return null;
			values.set(key, value);
			return "OK";
		},
		del: async (key) => values.delete(key),
		sadd: async (key, member) => {
			sets.set(key, new Set([...(sets.get(key) ?? []), member]));
		},
		smembers: async (key) => [...(sets.get(key) ?? [])],
		expire: async () => 1,
	};
}

let devStore: RoundStore | null = null;

/** Null in production without Upstash: the game is then unavailable, never silently lossy. */
export async function closeUpRoundStore(): Promise<RoundStore | null> {
	const { getRealtimeRedis } = await import("../realtime-redis");
	const redis = getRealtimeRedis();
	if (redis) return createRoundStore(redis as unknown as RoundRedis);
	if (process.env.NODE_ENV === "production") return null;
	devStore ??= createRoundStore(createMemoryRedis());
	return devStore;
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/round-store.test.ts`
Expected: 3 pass.

---

### Task 6: The routes

**Files:**
- Create: `apps/server/src/routes/close-up.ts`
- Modify: `apps/server/src/server/app.ts` (import beside `jobsRoute`, `.use` after `.use(jobsRoute)`)
- Test: `apps/server/src/routes/close-up.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
			: { id, title: `Title ${id}`, year: 2000 + id, genres: null, people: null },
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
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/routes/close-up.test.ts`
Expected: FAIL, cannot find module `./close-up`.

- [ ] **Step 3: Write the route**

```ts
import { Elysia, t } from "elysia";

import { type CloseUpMedium, compareGuess } from "../lib/close-up/clues";
import {
	type CloseUpPuzzle,
	puzzleForDate,
	puzzleForStill,
	stillSourceUrl,
} from "../lib/close-up/puzzles";
import {
	addEntry,
	FULL_VIEW,
	hasGuessed,
	type Round,
	type RoundEntry,
	roundStatus,
	viewRect,
} from "../lib/close-up/round";
import { closeUpRoundStore } from "../lib/close-up/round-store";
import { loadTitleFacts } from "../lib/close-up/title-facts";
import { hit } from "../lib/rate-limit";
import { waitlistClientIp } from "../lib/waitlist-input";

const TITLE_PATH: Record<CloseUpMedium, string> = {
	movie: "/movies",
	tv: "/tv",
	game: "/games",
};

const NO_PUZZLE = { code: "NO_PUZZLE", message: "There is no Close-up today." };
const UNAVAILABLE = {
	code: "UNAVAILABLE",
	message: "Close-up isn't available right now. Try again in a few minutes.",
};
const TITLE_UNAVAILABLE = {
	code: "TITLE_UNAVAILABLE",
	message: "We couldn't check that title. You still have this try.",
};
const ROUND_OVER = { code: "ROUND_OVER", message: "This round is over." };
const ALREADY_GUESSED = {
	code: "ALREADY_GUESSED",
	message: "You already guessed that one.",
};
const STILL_CHECKING = {
	code: "STILL_CHECKING",
	message: "Still checking your last guess.",
};
const SLOW_DOWN = {
	code: "SLOW_DOWN",
	message: "Too many guesses. Wait a minute.",
};

/** Everything the page may know. The answer appears only once the round is over. */
function roundView(puzzle: CloseUpPuzzle, round: Round) {
	const status = roundStatus(round);
	const seen = puzzle.widths
		.slice(0, round.entries.length + 1)
		.map((size, i) => ({
			rect: viewRect(puzzle.focus, size),
			description: puzzle.descriptions[i] ?? "",
		}));
	const isOver = status !== "playing";
	return {
		number: puzzle.number,
		medium: puzzle.medium,
		status,
		stillUrl: `/api/close-up/still/${puzzle.stillKey}`,
		entries: round.entries,
		views: isOver
			? [
					...seen,
					{ rect: FULL_VIEW, description: `The full still from ${puzzle.title}` },
				]
			: seen,
		answer: isOver
			? {
					id: puzzle.titleId,
					title: puzzle.title,
					year: puzzle.year,
					platforms: puzzle.platforms,
					href: `${TITLE_PATH[puzzle.medium]}/${puzzle.titleId}`,
				}
			: null,
	};
}

type EntryResult =
	| { entry: RoundEntry }
	| { refusal: typeof TITLE_UNAVAILABLE | typeof ALREADY_GUESSED };

async function buildEntry(
	puzzle: CloseUpPuzzle,
	round: Round,
	titleId: number | null,
): Promise<EntryResult> {
	if (titleId == null) return { entry: { kind: "skip" } };
	const [guessed, answer] = await Promise.all([
		loadTitleFacts(puzzle.medium, titleId),
		loadTitleFacts(puzzle.medium, puzzle.titleId),
	]);
	if (!guessed || !answer) return { refusal: TITLE_UNAVAILABLE };
	// `guessed.id` is the main game when someone picked a special edition.
	if (hasGuessed(round, guessed.id)) return { refusal: ALREADY_GUESSED };
	const correct = guessed.id === puzzle.titleId;
	return {
		entry: {
			kind: "guess",
			titleId: guessed.id,
			title: guessed.title,
			correct,
			clues: correct ? null : compareGuess(guessed, answer),
		},
	};
}

const DateField = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
/** `t-` is an invited tester, `g-` is anyone else. */
const PlayerField = t.String({ pattern: "^[tg]-[a-z0-9-]{8,40}$" });

export const closeUpRoute = new Elysia({
	prefix: "/api/close-up",
	tags: ["close-up"],
})
	.get(
		"/today",
		async ({ query, set, status }) => {
			set.headers["cache-control"] = "private, no-store";
			const puzzle = puzzleForDate(query.date, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				const store = await closeUpRoundStore();
				if (!store) return status(503, UNAVAILABLE);
				return roundView(puzzle, await store.load(query.date, query.player));
			} catch (error) {
				console.error("[close-up] load failed", error);
				return status(503, UNAVAILABLE);
			}
		},
		{ query: t.Object({ date: DateField, player: PlayerField }) },
	)
	.post(
		"/guess",
		async ({ body, request, status }) => {
			const ip = waitlistClientIp(request.headers);
			if (
				!hit(`close-up:${body.player}`, { limit: 20, windowMs: 60_000 }).ok ||
				!hit(`close-up-ip:${ip}`, { limit: 120, windowMs: 60_000 }).ok
			) {
				return status(429, SLOW_DOWN);
			}
			const { date, player, titleId } = body;
			const puzzle = puzzleForDate(date, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				const store = await closeUpRoundStore();
				if (!store) return status(503, UNAVAILABLE);
				const outcome = await store.exclusively(date, player, async () => {
					const round = await store.load(date, player);
					if (roundStatus(round) !== "playing") return { refusal: ROUND_OVER };
					const result = await buildEntry(puzzle, round, titleId);
					if ("refusal" in result) return result;
					const next = addEntry(round, result.entry);
					await store.save(date, player, next);
					return { round: next };
				});
				if (!outcome) return status(409, STILL_CHECKING);
				if ("round" in outcome) return roundView(puzzle, outcome.round);
				return outcome.refusal === TITLE_UNAVAILABLE
					? status(503, outcome.refusal)
					: status(409, outcome.refusal);
			} catch (error) {
				console.error("[close-up] guess failed", error);
				return status(503, UNAVAILABLE);
			}
		},
		{
			body: t.Object({
				date: DateField,
				player: PlayerField,
				/** Null is a skip. */
				titleId: t.Union([t.Integer({ minimum: 1 }), t.Null()]),
			}),
		},
	)
	.get(
		"/still/:key",
		async ({ params, status }) => {
			const puzzle = puzzleForStill(params.key, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				// The address comes only from our own puzzle file, never from the request.
				const upstream = await fetch(stillSourceUrl(puzzle));
				if (!upstream.ok || !upstream.body) return status(502, UNAVAILABLE);
				return new Response(upstream.body, {
					headers: {
						"Content-Type":
							upstream.headers.get("content-type") ?? "image/jpeg",
						"Cache-Control": "private, max-age=86400",
						"X-Robots-Tag": "noindex",
					},
				});
			} catch (error) {
				console.error("[close-up] still failed", error);
				return status(502, UNAVAILABLE);
			}
		},
		{ params: t.Object({ key: t.String({ maxLength: 40 }) }) },
	);
```

- [ ] **Step 4: Register it**

In `apps/server/src/server/app.ts`, beside the `jobsRoute` import:

```ts
import { closeUpRoute } from "../routes/close-up";
```

and directly after `.use(jobsRoute)`:

```ts
	.use(closeUpRoute)
```

- [ ] **Step 5: Run the tests**

Run: `cd apps/server && bun test src/routes/close-up.test.ts`
Expected: 9 pass.

Run: `cd apps/server && bun test src/lib/close-up/clues.test.ts src/lib/close-up/round.test.ts src/lib/close-up/puzzles.test.ts src/lib/close-up/title-facts.test.ts src/lib/close-up/round-store.test.ts`
Expected: 26 pass.

- [ ] **Step 6: Check types**

Run from the repo root: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep -i close-up`
Expected: no output.

---

### Task 7: The page

**Files:**
- Create: `apps/web/src/lib/close-up.ts`
- Test: `apps/web/src/lib/close-up.test.ts`
- Create: `apps/web/src/components/close-up/close-up-still.tsx`
- Create: `apps/web/src/components/close-up/close-up-guess-field.tsx`
- Create: `apps/web/src/components/close-up/close-up-guesses.tsx`
- Create: `apps/web/src/components/close-up/close-up-result.tsx`
- Create: `apps/web/src/components/close-up/close-up-game.tsx`
- Create: `apps/web/src/app/(app)/close-up/page.tsx`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import {
	type CloseUpEntry,
	clueLines,
	localDate,
	resultLine,
	shareText,
} from "./close-up";

const skip: CloseUpEntry = { kind: "skip" };
const wrong: CloseUpEntry = {
	kind: "guess",
	titleId: 2,
	title: "Wrong Film",
	correct: false,
	clues: {
		year: "earlier",
		genres: { kind: "shared", names: ["Drama", "Crime"] },
		people: { kind: "none" },
	},
};
const right: CloseUpEntry = {
	kind: "guess",
	titleId: 1,
	title: "Right Film",
	correct: true,
	clues: null,
};

describe("shareText", () => {
	test("a win shows the tries and never a title", () => {
		const text = shareText({
			number: 12,
			status: "won",
			entries: [wrong, skip, right],
			url: "https://example.test/close-up",
		});
		expect(text).toBe(
			"Sense Close-up 12 · 3/5\n○○●\nhttps://example.test/close-up",
		);
	});

	test("a loss reads X/5", () => {
		const text = shareText({
			number: 3,
			status: "lost",
			entries: [wrong, skip, skip, skip, skip],
			url: "https://example.test/close-up",
		});
		expect(text).toContain("X/5\n○○○○○");
	});
});

describe("clueLines", () => {
	test("explains the three clues in words", () => {
		if (wrong.kind !== "guess" || !wrong.clues) throw new Error("bad fixture");
		expect(clueLines(wrong.clues, "movie")).toEqual([
			{ label: "Year", text: "The answer is older" },
			{ label: "Genre", text: "Shares Drama and Crime" },
			{ label: "People", text: "No one in common" },
		]);
	});

	test("games talk about makers, and missing facts say so", () => {
		const lines = clueLines(
			{
				year: "unknown",
				genres: { kind: "unknown" },
				people: { kind: "none" },
			},
			"game",
		);
		expect(lines).toEqual([
			{ label: "Year", text: "Unknown" },
			{ label: "Genre", text: "Unknown" },
			{ label: "Made by", text: "Different makers" },
		]);
	});
});

test("resultLine states the result without teasing", () => {
	expect(resultLine("won", 1)).toBe("Got it on the first try");
	expect(resultLine("won", 3)).toBe("Got it in 3");
	expect(resultLine("lost", 5)).toBe("The answer was");
});

test("localDate uses the player's own calendar", () => {
	expect(localDate(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/web && bun test src/lib/close-up.test.ts`
Expected: FAIL, cannot find module `./close-up`.

- [ ] **Step 3: Write `apps/web/src/lib/close-up.ts`**

The only import that touches environment variables is loaded inside the request helper, so the test runs without them.

```ts
/** Client half of the Close-up trial. Types mirror `apps/server/src/routes/close-up.ts`. */

export const MAX_TRIES = 5;

export type CloseUpMedium = "movie" | "tv" | "game";

export type SharedClue =
	| { kind: "unknown" }
	| { kind: "none" }
	| { kind: "shared"; names: string[] };

export type CloseUpClues = {
	year: "unknown" | "same" | "earlier" | "later";
	genres: SharedClue;
	people: SharedClue;
};

export type CloseUpEntry =
	| { kind: "skip" }
	| {
			kind: "guess";
			titleId: number;
			title: string;
			correct: boolean;
			clues: CloseUpClues | null;
	  };

export type CloseUpView = {
	rect: { x: number; y: number; size: number };
	description: string;
};

export type CloseUpAnswer = {
	id: number;
	title: string;
	year: number | null;
	platforms: string[];
	href: string;
};

export type CloseUpStatus = "playing" | "won" | "lost";

export type CloseUpRound = {
	number: number;
	medium: CloseUpMedium;
	status: CloseUpStatus;
	stillUrl: string;
	entries: CloseUpEntry[];
	views: CloseUpView[];
	answer: CloseUpAnswer | null;
};

export const MEDIUM_LABEL: Record<CloseUpMedium, string> = {
	movie: "Film",
	tv: "Show",
	game: "Game",
};

/** `YYYY-MM-DD` on the player's own calendar. */
export function localDate(now: Date): string {
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

const YEAR_TEXT: Record<CloseUpClues["year"], string> = {
	unknown: "Unknown",
	same: "Same year",
	earlier: "The answer is older",
	later: "The answer is newer",
};

function sharedText(clue: SharedClue, none: string): string {
	if (clue.kind === "unknown") return "Unknown";
	if (clue.kind === "none") return none;
	const list = new Intl.ListFormat("en", { type: "conjunction" });
	return `Shares ${list.format(clue.names)}`;
}

export function clueLines(
	clues: CloseUpClues,
	medium: CloseUpMedium,
): { label: string; text: string }[] {
	const isGame = medium === "game";
	return [
		{ label: "Year", text: YEAR_TEXT[clues.year] },
		{ label: "Genre", text: sharedText(clues.genres, "No shared genre") },
		{
			label: isGame ? "Made by" : "People",
			text: sharedText(
				clues.people,
				isGame ? "Different makers" : "No one in common",
			),
		},
	];
}

export function resultLine(status: CloseUpStatus, tries: number): string {
	if (status !== "won") return "The answer was";
	return tries === 1 ? "Got it on the first try" : `Got it in ${tries}`;
}

export function shareText(input: {
	number: number;
	status: CloseUpStatus;
	entries: readonly CloseUpEntry[];
	url: string;
}): string {
	const score = input.status === "won" ? input.entries.length : "X";
	const dots = input.entries
		.map((entry) => (entry.kind === "guess" && entry.correct ? "●" : "○"))
		.join("");
	return `Sense Close-up ${input.number} · ${score}/${MAX_TRIES}\n${dots}\n${input.url}`;
}

const PLAYER_KEY = "still:close-up-player:v1";
const PLAYER_PATTERN = /^[tg]-[a-z0-9-]{8,40}$/;

/**
 * An invited tester's code arrives as `?p=`. It is remembered, then removed from
 * the address bar so a copied link does not carry it. Others get a random id.
 */
export function closeUpPlayer(): string {
	const url = new URL(window.location.href);
	const invited = url.searchParams.get("p");
	if (invited !== null) {
		url.searchParams.delete("p");
		window.history.replaceState(window.history.state, "", url);
	}
	const valid = (value: string | null): value is string =>
		value !== null && PLAYER_PATTERN.test(value);
	try {
		const saved = window.localStorage.getItem(PLAYER_KEY);
		const player = valid(invited)
			? invited
			: valid(saved)
				? saved
				: `g-${crypto.randomUUID()}`;
		window.localStorage.setItem(PLAYER_KEY, player);
		return player;
	} catch {
		// Storage is blocked: the round works, but a reload starts again.
		return valid(invited) ? invited : `g-${crypto.randomUUID()}`;
	}
}

export type CloseUpResult =
	| { ok: true; round: CloseUpRound }
	| { ok: false; code: string; message: string };

const FAILED: CloseUpResult = {
	ok: false,
	code: "FAILED",
	message: "We couldn't reach Sense. Check your connection and try again.",
};

async function request(
	path: string,
	init?: RequestInit,
): Promise<CloseUpResult> {
	try {
		const { stillApiOrigin } = await import("@/lib/still-api-origin");
		const response = await fetch(new URL(path, stillApiOrigin()), {
			...init,
			credentials: "include",
		});
		const body = (await response.json()) as unknown;
		if (response.ok) return { ok: true, round: body as CloseUpRound };
		const problem = body as { code?: string; message?: string };
		return problem.message
			? {
					ok: false,
					code: problem.code ?? "FAILED",
					message: problem.message,
				}
			: FAILED;
	} catch {
		return FAILED;
	}
}

export function fetchCloseUpRound(
	date: string,
	player: string,
): Promise<CloseUpResult> {
	const query = new URLSearchParams({ date, player });
	return request(`/api/close-up/today?${query}`);
}

export function sendCloseUpGuess(input: {
	date: string;
	player: string;
	titleId: number | null;
}): Promise<CloseUpResult> {
	return request("/api/close-up/guess", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(input),
	});
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/web && bun test src/lib/close-up.test.ts`
Expected: 6 pass.

- [ ] **Step 5: Write `close-up-still.tsx`**

`scale(1/size)` around the top-left corner, after moving the view's corner to zero, shows exactly that part of the still. Changing the transform is the camera move.

```tsx
"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";

import type { CloseUpView } from "@/lib/close-up";

export function CloseUpStill({
	src,
	view,
}: {
	src: string;
	view: CloseUpView;
}) {
	const [attempt, setAttempt] = useState(0);
	const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
	const { x, y, size } = view.rect;

	return (
		<div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-background">
			{state === "failed" ? (
				<div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
					<p className="text-muted-foreground text-sm">
						We couldn't load the picture.
					</p>
					<Button
						className="min-h-11 rounded-full bg-card px-5 font-medium text-sm"
						onClick={() => {
							setState("loading");
							setAttempt((n) => n + 1);
						}}
					>
						Try again
					</Button>
				</div>
			) : (
				// biome-ignore lint/performance/noImgElement: the optimizer would keep a resized copy of the still.
				<img
					key={attempt}
					// A cached image can finish before React attaches `onLoad`.
					ref={(node) => {
						if (node?.complete && node.naturalWidth > 0) setState("ready");
					}}
					src={src}
					alt={view.description}
					draggable={false}
					onLoad={() => setState("ready")}
					onError={() => setState("failed")}
					className="absolute inset-0 size-full origin-top-left select-none object-cover transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
					style={{
						opacity: state === "ready" ? 1 : 0,
						transform: `scale(${1 / size}) translate(${-x * 100}%, ${-y * 100}%)`,
					}}
				/>
			)}
		</div>
	);
}
```

- [ ] **Step 6: Write `close-up-guess-field.tsx`**

Choosing a title does not send it. The Guess button does, so a slip costs nothing.

```tsx
"use client";

import { useAsyncOptions } from "@ui-sdk/react/async-options";
import { Button } from "@ui-sdk/react/button";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemText,
	ComboboxLabel,
	ComboboxList,
} from "@ui-sdk/react/combobox";
import { useState } from "react";

import { type CloseUpMedium, MEDIUM_LABEL } from "@/lib/close-up";
import {
	fetchGamesSearch,
	fetchMoviesSearch,
	fetchTvSearch,
} from "@/lib/still-api-fetch";

type Option = { id: string; label: string };

const MAX_OPTIONS = 8;

type TmdbRow = {
	id: number;
	title: string;
	release_date?: string;
	first_air_date?: string;
};
type GameRow = { igdbId: number; title: string };

async function searchTitles(
	medium: CloseUpMedium,
	query: string,
	signal: AbortSignal,
): Promise<Option[]> {
	if (medium === "game") {
		const { data, error } = await fetchGamesSearch(query, {
			signal,
			limit: MAX_OPTIONS,
		});
		if (error) throw new Error(`Search failed: ${error.status}`);
		const rows = (data as { results?: GameRow[] } | null)?.results ?? [];
		return rows.map((row) => ({ id: String(row.igdbId), label: row.title }));
	}
	const search = medium === "movie" ? fetchMoviesSearch : fetchTvSearch;
	const { data, error } = await search(query, { signal });
	if (error) throw new Error(`Search failed: ${error.status}`);
	const rows = (data as { results?: TmdbRow[] } | null)?.results ?? [];
	return rows.slice(0, MAX_OPTIONS).map((row) => {
		const year = (row.release_date ?? row.first_air_date ?? "").slice(0, 4);
		return {
			id: String(row.id),
			label: year ? `${row.title} (${year})` : row.title,
		};
	});
}

export function CloseUpGuessField({
	medium,
	busy,
	onGuess,
}: {
	medium: CloseUpMedium;
	busy: boolean;
	/** Null is a skip. Resolves true when the try was recorded. */
	onGuess: (titleId: number | null) => Promise<boolean>;
}) {
	const [choice, setChoice] = useState<Option | null>(null);
	const [query, setQuery] = useState("");
	const options = useAsyncOptions<Option>(
		(text, { signal }) => searchTitles(medium, text, signal),
		{ debounce: 250, minLength: 2 },
	);

	async function send(titleId: number | null) {
		const recorded = await onGuess(titleId);
		if (!recorded) return;
		setChoice(null);
		setQuery("");
		options.setQuery("");
	}

	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (choice && !busy) void send(Number(choice.id));
			}}
		>
			<Combobox<Option>
				value={choice}
				onValueChange={setChoice}
				query={query}
				onQueryChange={(text) => {
					setQuery(text);
					options.setQuery(text);
				}}
				filter={false}
				status={options.status}
				itemToLabel={(item) => item.label}
				itemToValue={(item) => item.id}
				isItemEqualToValue={(a, b) => a.id === b.id}
				autoHighlight
				disabled={busy}
			>
				<ComboboxLabel className="font-medium text-sm">
					Which {MEDIUM_LABEL[medium].toLowerCase()} is this?
				</ComboboxLabel>
				<ComboboxInput
					placeholder="Search for a title"
					autoComplete="off"
					className="min-h-12 w-full rounded-full bg-background px-5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
				/>
				<ComboboxContent
					sideOffset={8}
					className="z-50 max-h-72 w-(--anchor-width) overflow-y-auto rounded-2xl bg-popover p-1.5"
				>
					<ComboboxList>
						{options.items.map((item) => (
							<ComboboxItem<Option>
								key={item.id}
								value={item}
								label={item.label}
								className="flex min-h-11 cursor-pointer items-center rounded-xl px-3.5 text-sm data-highlighted:bg-muted"
							>
								<ComboboxItemText />
							</ComboboxItem>
						))}
					</ComboboxList>
					<ComboboxEmpty className="px-3.5 py-3 text-muted-foreground text-sm">
						{options.status === "error"
							? "Search isn't working. Try again."
							: options.status === "loading"
								? "Searching"
								: query.trim().length < 2
									? "Type at least two letters"
									: "No titles found"}
					</ComboboxEmpty>
				</ComboboxContent>
			</Combobox>
			<div className="flex items-center gap-2">
				<Button
					type="submit"
					disabled={busy || !choice}
					className="min-h-11 flex-1 rounded-full bg-foreground px-6 font-semibold text-background text-sm disabled:opacity-40"
				>
					Guess
				</Button>
				<Button
					type="button"
					disabled={busy}
					onClick={() => void send(null)}
					className="min-h-11 rounded-full bg-background px-6 font-medium text-sm disabled:opacity-40"
				>
					Skip
				</Button>
			</div>
		</form>
	);
}
```

- [ ] **Step 7: Write `close-up-guesses.tsx`**

```tsx
import {
	type CloseUpEntry,
	type CloseUpMedium,
	clueLines,
	MAX_TRIES,
} from "@/lib/close-up";

export function CloseUpGuesses({
	entries,
	medium,
}: {
	entries: readonly CloseUpEntry[];
	medium: CloseUpMedium;
}) {
	if (entries.length === 0) return null;
	return (
		<ol className="flex flex-col gap-2" aria-label="Your tries">
			{entries.map((entry, index) => (
				<li
					// Tries are only ever added at the end.
					key={`${index}-${entry.kind === "guess" ? entry.titleId : "skip"}`}
					className="rounded-2xl bg-background px-4 py-3"
				>
					<div className="flex items-baseline justify-between gap-3">
						<p className="font-medium text-sm">
							{entry.kind === "skip" ? "Skipped" : entry.title}
							{entry.kind === "guess" && entry.correct ? " (correct)" : null}
						</p>
						<p className="shrink-0 text-muted-foreground text-xs tabular-nums">
							{index + 1} of {MAX_TRIES}
						</p>
					</div>
					{entry.kind === "guess" && entry.clues ? (
						<dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
							{clueLines(entry.clues, medium).map((line) => (
								<div key={line.label} className="min-w-0">
									<dt className="text-muted-foreground text-xs">
										{line.label}
									</dt>
									<dd className="text-pretty">{line.text}</dd>
								</div>
							))}
						</dl>
					) : null}
				</li>
			))}
		</ol>
	);
}
```

- [ ] **Step 8: Write `close-up-result.tsx`**

```tsx
"use client";

import { Button } from "@ui-sdk/react/button";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useGameQuickLog } from "@/components/games/game-quick-log-sheet";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { authClient } from "@/lib/auth-client";
import {
	type CloseUpAnswer,
	type CloseUpMedium,
	type CloseUpRound,
	resultLine,
	shareText,
} from "@/lib/close-up";
import { stillApiOrigin } from "@/lib/still-api-origin";

const SECONDARY =
	"inline-flex min-h-11 items-center justify-center rounded-full bg-background px-5 font-medium text-sm disabled:opacity-40";

async function saveForLater(
	medium: CloseUpMedium,
	id: number,
): Promise<boolean> {
	const path = medium === "game" ? "/api/game-wishlist" : "/api/watchlist";
	const body =
		medium === "game"
			? { gameId: id }
			: medium === "tv"
				? { tvId: id }
				: { movieId: id };
	try {
		const response = await fetch(new URL(path, stillApiOrigin()), {
			method: "POST",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		return response.ok;
	} catch {
		return false;
	}
}

export function CloseUpResult({
	round,
	answer,
	focusOnMount,
}: {
	round: CloseUpRound;
	answer: CloseUpAnswer;
	/** True when the round ended just now, not on a reload. */
	focusOnMount: boolean;
}) {
	const { data: session } = authClient.useSession();
	const openQuickLog = useQuickLog((s) => s.open);
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const [saved, setSaved] = useState(false);
	const isGame = round.medium === "game";
	const listName = isGame ? "wishlist" : "watchlist";

	useEffect(() => {
		if (focusOnMount) headingRef.current?.focus();
	}, [focusOnMount]);

	async function save() {
		if (!session?.user) return openGuestAccountDialog();
		if (await saveForLater(round.medium, answer.id)) setSaved(true);
		else toast.error(`Couldn't add it to your ${listName}. Try again.`);
	}

	function log() {
		if (!session?.user) return openGuestAccountDialog();
		if (isGame) {
			openGameQuickLog({
				gameId: answer.id,
				title: answer.title,
				platforms: answer.platforms,
			});
			return;
		}
		openQuickLog({
			...(round.medium === "tv"
				? { tvId: answer.id }
				: { movieId: answer.id }),
			movieTitle: answer.title,
		});
	}

	async function share() {
		const text = shareText({
			number: round.number,
			status: round.status,
			entries: round.entries,
			url: `${window.location.origin}/close-up`,
		});
		try {
			await navigator.clipboard.writeText(text);
			toast.success("Result copied");
		} catch {
			toast.error("Couldn't copy your result.");
		}
	}

	return (
		<section className="flex flex-col gap-4">
			<h2
				ref={headingRef}
				tabIndex={-1}
				className="text-balance font-semibold text-2xl outline-none"
			>
				<span className="block font-normal text-base text-muted-foreground">
					{resultLine(round.status, round.entries.length)}
				</span>
				{answer.title}
				{answer.year ? ` (${answer.year})` : null}
			</h2>
			<div className="flex flex-wrap gap-2">
				<Button
					onClick={share}
					className="min-h-11 rounded-full bg-foreground px-6 font-semibold text-background text-sm"
				>
					Copy result
				</Button>
				<Button onClick={save} disabled={saved} className={SECONDARY}>
					{saved ? `On your ${listName}` : `Add to ${listName}`}
				</Button>
				<Button onClick={log} className={SECONDARY}>
					Log it
				</Button>
				<Link href={answer.href} className={SECONDARY}>
					Open title page
				</Link>
			</div>
			<p className="text-muted-foreground text-xs">
				{isGame
					? "Image from IGDB.com."
					: "Image from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB."}
			</p>
		</section>
	);
}
```

- [ ] **Step 9: Write `close-up-game.tsx`**

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
	type CloseUpRound,
	closeUpPlayer,
	clueLines,
	fetchCloseUpRound,
	localDate,
	MAX_TRIES,
	MEDIUM_LABEL,
	sendCloseUpGuess,
} from "@/lib/close-up";

import { CloseUpGuessField } from "./close-up-guess-field";
import { CloseUpGuesses } from "./close-up-guesses";
import { CloseUpResult } from "./close-up-result";
import { CloseUpStill } from "./close-up-still";

type Session = { date: string; player: string };

/** What a screen reader hears after a try. */
function announce(round: CloseUpRound): string {
	const last = round.entries.at(-1);
	if (!last || round.status !== "playing") return "";
	const left = MAX_TRIES - round.entries.length;
	const tries = `${left} ${left === 1 ? "try" : "tries"} left.`;
	if (last.kind === "skip" || !last.clues) return `Skipped. ${tries}`;
	const clues = clueLines(last.clues, round.medium)
		.map((line) => `${line.label}: ${line.text}.`)
		.join(" ");
	return `Not ${last.title}. ${clues} ${tries}`;
}

export function CloseUpGame() {
	// The date is fixed on load, so a round open at midnight can be finished.
	const sessionRef = useRef<Session | null>(null);
	const [round, setRound] = useState<CloseUpRound | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [endedNow, setEndedNow] = useState(false);

	const load = useCallback(async () => {
		sessionRef.current ??= {
			date: localDate(new Date()),
			player: closeUpPlayer(),
		};
		const { date, player } = sessionRef.current;
		setProblem(null);
		const result = await fetchCloseUpRound(date, player);
		if (result.ok) setRound(result.round);
		else setProblem(result.message);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	async function guess(titleId: number | null): Promise<boolean> {
		if (!sessionRef.current || busy) return false;
		setBusy(true);
		setProblem(null);
		const result = await sendCloseUpGuess({ ...sessionRef.current, titleId });
		setBusy(false);
		if (!result.ok) {
			setProblem(result.message);
			// Another tab finished the round: show where it really stands.
			if (result.code === "ROUND_OVER") await load();
			return false;
		}
		setRound(result.round);
		if (result.round.status !== "playing") setEndedNow(true);
		return true;
	}

	if (!round) {
		return (
			<div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl bg-background">
				<p role="status" className="px-6 text-center text-muted-foreground">
					{problem ?? "Loading today's Close-up"}
				</p>
				{problem ? (
					<button
						type="button"
						onClick={() => void load()}
						className="min-h-11 rounded-full bg-card px-5 font-medium text-sm"
					>
						Try again
					</button>
				) : null}
			</div>
		);
	}

	const view = round.views.at(-1);
	return (
		<div className="flex flex-col gap-5">
			<p className="flex items-center justify-between text-muted-foreground text-sm">
				<span>
					No. {round.number} · {MEDIUM_LABEL[round.medium]}
				</span>
				{round.status === "playing" ? (
					<span className="tabular-nums">
						Try {round.entries.length + 1} of {MAX_TRIES}
					</span>
				) : null}
			</p>
			{view ? <CloseUpStill src={round.stillUrl} view={view} /> : null}
			<p role="status" className="sr-only">
				{announce(round)}
			</p>
			{problem ? (
				<p role="alert" className="text-destructive text-sm">
					{problem}
				</p>
			) : null}
			{round.answer ? (
				<CloseUpResult
					round={round}
					answer={round.answer}
					focusOnMount={endedNow}
				/>
			) : (
				<CloseUpGuessField medium={round.medium} busy={busy} onGuess={guess} />
			)}
			<CloseUpGuesses entries={round.entries} medium={round.medium} />
		</div>
	);
}
```

- [ ] **Step 10: Write the page**

It gets no share image and no link from anywhere: it is an unlisted trial, not a public page. Those come with the full version.

```tsx
import type { Metadata } from "next";

import { CloseUpGame } from "@/components/close-up/close-up-game";

export const metadata: Metadata = {
	title: "Close-up",
	robots: { index: false, follow: false },
};

export default function CloseUpPage() {
	return (
		<div className="flex flex-1 flex-col rounded-3xl bg-card px-4 py-8 sm:px-8">
			<div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
				<header className="flex flex-col gap-1">
					<h1 className="font-semibold text-3xl">Close-up</h1>
					<p className="text-pretty text-muted-foreground">
						Name it from a detail. Each miss pulls the camera back.
					</p>
				</header>
				<CloseUpGame />
			</div>
		</div>
	);
}
```

- [ ] **Step 11: Check types and format**

Run from the repo root: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -i close-up`
Expected: no output. Do not use `npx tsc` inside `apps/web`; it passes without checking.

Then format the files from Tasks 1 to 7 by listing each one after `bunx biome check --write`. Leave out `games.ts` and `app.ts`.

---

### Task 8: The five puzzles

**Files:**
- Create: `apps/server/scripts/close-up-picker.ts`
- Modify: `apps/server/src/lib/close-up/puzzles.ts` (the `PUZZLES` list)

- [ ] **Step 1: Write the picker**

```ts
/**
 * Makes a local page for choosing a still and its focus point.
 * bun run scripts/close-up-picker.ts <movie|tv|game> <id> <output.html>
 */
import { tmdbApi } from "../src/lib/tmdb";
import { postIgdb } from "../src/routes/games";

type Still = { ref: string; url: string; width: number };

const [medium, rawId, output] = process.argv.slice(2);
const id = Number(rawId);
if (
	!output ||
	!Number.isInteger(id) ||
	!["movie", "tv", "game"].includes(medium ?? "")
) {
	console.error(
		"Usage: bun run scripts/close-up-picker.ts <movie|tv|game> <id> <output.html>",
	);
	process.exit(1);
}

const isWide = (width: number, height: number) =>
	width >= 1920 && Math.abs(width / height - 16 / 9) < 0.02;

async function tmdbStills(): Promise<{ title: string; stills: Still[] }> {
	const isMovie = medium === "movie";
	const title = isMovie
		? (await tmdbApi.movieBasic(id)).title
		: (await tmdbApi.tvBasic(id)).name;
	const images = isMovie
		? await tmdbApi.movieImages(id)
		: await tmdbApi.tvImages(id);
	const stills = (images.backdrops ?? [])
		.filter((image) => isWide(image.width ?? 0, image.height ?? 1))
		.map((image) => ({
			ref: image.file_path,
			url: `https://image.tmdb.org/t/p/original${image.file_path}`,
			width: image.width ?? 0,
		}));
	return { title, stills };
}

async function igdbStills(): Promise<{ title: string; stills: Still[] }> {
	const rows = (await postIgdb(
		"games",
		`fields name,screenshots.image_id,screenshots.width,screenshots.height; where id = ${id};`,
	)) as
		| {
				name: string;
				screenshots?: { image_id: string; width: number; height: number }[];
		  }[]
		| null;
	const game = rows?.[0];
	if (!game) throw new Error(`IGDB has no game ${id}, or its keys are missing`);
	const stills = (game.screenshots ?? [])
		.filter((shot) => isWide(shot.width, shot.height))
		.map((shot) => ({
			ref: shot.image_id,
			url: `https://images.igdb.com/igdb/image/upload/t_original/${shot.image_id}.jpg`,
			width: shot.width,
		}));
	return { title: game.name, stills };
}

const { title, stills } =
	medium === "game" ? await igdbStills() : await tmdbStills();

const data = JSON.stringify(stills).replaceAll("<", "\\u003c");
await Bun.write(
	output,
	`<!doctype html><meta charset="utf-8"><title>Close-up picker</title>
<style>
body{font:16px system-ui;margin:24px;background:#151515;color:#eee}
#views{display:flex;gap:8px;position:sticky;top:0;background:#151515;padding:8px 0}
#views div{width:19%;aspect-ratio:16/9;overflow:hidden;position:relative}
#views img{position:absolute;inset:0;width:100%;height:100%;transform-origin:0 0}
#all{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#all img{width:100%;cursor:crosshair}
pre{user-select:all;min-height:5em}
</style>
<p>Click the detail to start from.</p><pre id="out"></pre><div id="views"></div><div id="all"></div>
<script>
const stills=${data};
for(const s of stills){
  const i=new Image();i.src=s.url;i.loading="lazy";
  i.onclick=e=>{
    const r=i.getBoundingClientRect();
    const fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height;
    const widths=s.width*0.15>=480?[0.15,0.25,0.4,0.6,0.8]:[0.25,0.35,0.5,0.65,0.8];
    const at=(c,w)=>Math.min(Math.max(c-w/2,0),1-w);
    views.replaceChildren(...widths.map(w=>{
      const d=document.createElement("div"),v=new Image();v.src=s.url;
      v.style.transform="scale("+1/w+") translate("+-at(fx,w)*100+"%,"+-at(fy,w)*100+"%)";
      d.append(v);return d;
    }));
    out.textContent="stillRef: "+JSON.stringify(s.ref)+",\\nstillWidth: "+s.width+
      ",\\nfocus: { x: "+fx.toFixed(3)+", y: "+fy.toFixed(3)+" },\\nwidths: ["+widths.join(", ")+"],";
  };
  all.append(i);
}
</script>`,
);
console.log(`${title}: ${stills.length} stills -> ${output}`);
process.exit(0);
```

- [ ] **Step 2: Make one page per title**

Suggested titles, chosen to be well known but not instant:

| Day | Medium | Title to confirm | Id |
|---|---|---|---|
| 1 | movie | The Grand Budapest Hotel | 120467 |
| 2 | tv | Severance | 95396 |
| 3 | movie | Parasite | 496243 |
| 4 | game | Hades | 113112 |
| 5 | movie | Blade Runner 2049 | 335984 |

Run, for each row, with a path in the scratchpad folder and never in the repo:

```powershell
bun run apps/server/scripts/close-up-picker.ts movie 120467 "$env:TEMP\close-up-1.html"
```

Expected: the printed title matches the table. If it does not, the id is wrong: find the right one through Sense search and use that.

If a title has no suitable still, swap the title and keep the medium, so day five stays a film.

- [ ] **Step 3: Choose the stills with the user**

Reject any still with the title, a logo, credits, a watermark or poster art. Show the user the five views for each choice before going on.

- [ ] **Step 4: Fill `PUZZLES`**

One entry per day, `number` 1 to 5. Copy `stillRef`, `stillWidth`, `focus` and `widths` from the picker. This shows the shape, with made-up values:

```ts
const PUZZLES: readonly CloseUpPuzzle[] = [
	{
		number: 1,
		medium: "movie",
		titleId: 120467,
		title: "The Grand Budapest Hotel",
		year: 2014,
		platforms: [],
		stillKey: "q7m2x9c4vt",
		stillRef: "/from-the-picker.jpg",
		stillWidth: 3840,
		focus: { x: 0.412, y: 0.633 },
		widths: [0.15, 0.25, 0.4, 0.6, 0.8],
		descriptions: [
			"What view 1 shows, in one sentence.",
			"What view 2 shows, in one sentence.",
			"What view 3 shows, in one sentence.",
			"What view 4 shows, in one sentence.",
			"What view 5 shows, in one sentence.",
		],
	},
];
```

- Make each `stillKey` with `bun -e "console.log(crypto.randomUUID().replaceAll('-','').slice(0,10))"`.
- For the game, set `platforms` to the list its page in Sense shows.
- Write each description while looking at that view. Say what is visible. Never name the title, a character or an actor.

- [ ] **Step 5: Run the checks**

Run: `cd apps/server && bun test src/lib/close-up/puzzles.test.ts`
Expected: 7 pass, now covering the five real puzzles.

- [ ] **Step 6: Note the time taken**

Write down how long the five puzzles took. The spec uses this to judge the staff work in the full version.

---

### Task 9: Links, report and a full play-through

**Files:**
- Create: `apps/server/src/lib/close-up/report.ts`
- Test: `apps/server/src/lib/close-up/report.test.ts`
- Create: `apps/server/scripts/close-up-links.ts`
- Create: `apps/server/scripts/close-up-report.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from "bun:test";

import { summariseDay } from "./report";
import type { Round, RoundEntry } from "./round";

const skip: RoundEntry = { kind: "skip" };
const right: RoundEntry = {
	kind: "guess",
	titleId: 1,
	title: "A",
	correct: true,
	clues: null,
};
const round = (...entries: RoundEntry[]): Round => ({ entries });

test("counts testers apart from everyone else", () => {
	const rows = [
		{ player: "t-one00000", round: round(skip, right) },
		{ player: "t-two00000", round: round(skip) },
		{ player: "g-other0000", round: round(right) },
	];
	expect(summariseDay(rows)).toEqual({
		testers: { played: 2, finished: 1, won: 1, averageTries: 2 },
		others: { played: 1, finished: 1, won: 1, averageTries: 1 },
	});
});

test("an empty day has no average", () => {
	expect(summariseDay([]).testers).toEqual({
		played: 0,
		finished: 0,
		won: 0,
		averageTries: null,
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/close-up/report.test.ts`
Expected: FAIL, cannot find module `./report`.

- [ ] **Step 3: Write `report.ts`**

```ts
import { type Round, roundStatus } from "./round";

export type PlayerRound = { player: string; round: Round };

function summarise(rows: readonly PlayerRound[]) {
	const played = rows.filter(({ round }) => round.entries.length > 0);
	const finished = played.filter(
		({ round }) => roundStatus(round) !== "playing",
	);
	const tries = finished.reduce((n, { round }) => n + round.entries.length, 0);
	return {
		played: played.length,
		finished: finished.length,
		won: finished.filter(({ round }) => roundStatus(round) === "won").length,
		averageTries:
			finished.length > 0
				? Math.round((tries / finished.length) * 10) / 10
				: null,
	};
}

export function summariseDay(rows: readonly PlayerRound[]) {
	const isTester = ({ player }: PlayerRound) => player.startsWith("t-");
	return {
		testers: summarise(rows.filter(isTester)),
		others: summarise(rows.filter((row) => !isTester(row))),
	};
}
```

- [ ] **Step 4: Run the test again**

Run: `cd apps/server && bun test src/lib/close-up/report.test.ts`
Expected: 2 pass.

- [ ] **Step 5: Write the two scripts**

`apps/server/scripts/close-up-links.ts`:

```ts
/** bun run scripts/close-up-links.ts https://your-sense-address */
const TESTERS = 10;
const origin = process.argv[2];
if (!origin || !URL.canParse(origin)) {
	console.error("Usage: bun run scripts/close-up-links.ts <site address>");
	process.exit(1);
}
for (let i = 1; i <= TESTERS; i += 1) {
	const code = `t-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
	console.log(`${i}. ${new URL(`/close-up?p=${code}`, origin)}`);
}
```

`apps/server/scripts/close-up-report.ts`:

```ts
/** Reads the Upstash project in apps/server/.env. Never writes. */
import { closeUpPuzzles, puzzleDate } from "../src/lib/close-up/puzzles";
import { summariseDay } from "../src/lib/close-up/report";
import {
	createRoundStore,
	type RoundRedis,
} from "../src/lib/close-up/round-store";
import { getRealtimeRedis } from "../src/lib/realtime-redis";

const redis = getRealtimeRedis();
if (!redis) {
	console.error("Upstash is not set in apps/server/.env, so there is no data.");
	process.exit(1);
}
const store = createRoundStore(redis as unknown as RoundRedis);
for (const puzzle of closeUpPuzzles()) {
	const date = puzzleDate(puzzle);
	const players = await store.players(date);
	const rows = await Promise.all(
		players.map(async (player) => ({
			player,
			round: await store.load(date, player),
		})),
	);
	console.log(`Day ${puzzle.number} (${date})`, summariseDay(rows));
}
process.exit(0);
```

- [ ] **Step 6: Play it in the browser**

Set `CLOSE_UP_TRIAL_START` in `apps/server/.env` to today's date and start the dev server with the preview tool. Local rounds use the Upstash project in that file when it is set, so use the code `t-localtest01` and leave it out of the results. Check each of these and fix what fails:

- [ ] `/close-up?p=t-localtest01` loads, and `?p=` disappears from the address bar.
- [ ] A wrong guess pulls the camera back as one move and shows three clue lines.
- [ ] The same title again shows "You already guessed that one." and the try number does not change.
- [ ] A skip uses a try and shows no clues.
- [ ] Reloading mid-round resumes it.
- [ ] A win shows the full still, title, credit and actions. The copied text has no title in it.
- [ ] A loss, as another player, shows "The answer was" and copies `X/5`.
- [ ] Signed out, **Add to watchlist** and **Log it** open the account dialog.
- [ ] Signed in, both work for a film, a show and the game. Move the start date to reach each one. Use a test account, so your own diary stays clean.
- [ ] The whole round can be played with the keyboard alone, and focus lands on the result.
- [ ] At 375 pixels wide nothing is cut off and the suggestions are reachable.
- [ ] With reduced motion, the view changes at once.
- [ ] The network panel shows no title, TMDb path or IGDB id for the answer before the round ends.

- [ ] **Step 7: Clean up**

Remove `CLOSE_UP_TRIAL_START` from `.env`. Delete the picker pages from the scratchpad folder. Run every Close-up test once more.

---

### Task 10: Before inviting anyone

This task needs the user. None of it may be done without their go-ahead.

- [ ] **Image terms.** The user asks TMDb and IGDB (`partner@igdb.com`) in writing. Draft for TMDb:

> We run Sense, a site where people keep a diary of films, shows and games. It has paid plans. We would like to add a free daily game that shows one still from TMDB, zoomed in, and reveals more of it with each guess. Nothing is cropped or stored in the trial. May we do this, do we need a commercial agreement, and would storing cropped copies be allowed later?

- [ ] **If TMDb says no or does not answer in time,** run the trial with stills whose owners allow it, or test only inside the team.
- [ ] **Start date.** The user picks day one. Set `DEFAULT_TRIAL_START` in `puzzles.ts`.
- [ ] **Deploying.** The checkout holds a lot of other unfinished work. Agree with the user what goes live with the trial before anything is committed or deployed.
- [ ] **Saving rounds.** Confirm that production has `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without them the game says it is unavailable.
- [ ] **Links.** Run `close-up-links.ts` with the live address. The user keeps the list of who has which link and sends them.

Message for day one, sent once:

> I'm trying out a tiny daily game. Name the film, show or game from one zoomed-in picture. It takes a minute, and there's a new one every day until day five: <your link>

- [ ] **No reminders** from day two to day five.
- [ ] **Day six.** Run `close-up-report.ts`, then ask each tester what was fun and what was annoying.
- [ ] **Decide.** Six or more of the 10 played on day five: plan the full version. Fewer: stop, and use the answers to choose what to try next.
