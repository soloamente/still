# Companion Title Matching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop Sense Companion from logging the wrong title when two titles share a name (live-action *Kingdom* logged as the anime). It should score candidates, use stronger hints from the player, and let patrons fix a wrong match once and have it remembered.

**Architecture:** The pure scorer `companion-title-match.ts` decides between hydrated TMDb candidates. The resolver `companion-title-resolver.ts` adds Redis caching, patron overrides and history. `CompanionNowWatching` uses the resolver and passes the outcome on as a `match` report. Three new Companion routes cover search, confirm and correct. The extension sends `hints` from Netflix and shows a title picker in the logged toast and the error toast.

**Tech Stack:** Bun + Elysia + Drizzle (Neon Postgres), Upstash Redis via `cacheRedis()`, zod, `bun:test`, the WXT MV3 extension with vendored PreMiD scripts and shadow-DOM toasts.

**Spec:** `docs/superpowers/specs/2026-11-27-companion-title-matching-design.md`

**Match report:** the runner-up choices, `provider` and `sourceKey` come back as a top-level `match` field on the heartbeat response (the spec was updated to say so). The logged toast and the error toast both read that one field.

**Repo notes for the engineer:**
- The working tree has a lot of unrelated uncommitted work. **Always `git add` only the files named in the task.** Never use `git add -A` or `git add .`.
- Server tests: `cd apps/server && bun test <path>`. Extension tests: `cd apps/sense-companion && bun test <path>`.
- Extension source imports use explicit `.ts` extensions (`from "./shim.ts"`). Server source uses extensionless imports.
- Never select whole `movie` / `tv` rows (`tmdb_json` is ~85KB each). Select only the columns you need.
- Neon HTTP has no transactions. Write multi-step changes as sequential statements.
- Commit format is `feat(companion): …` with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

## File map

**Server (create)**
- `apps/server/src/lib/companion-title-match.ts`: pure types, name normalization, source key, hydrate pick, hard rules, scoring, decision.
- `apps/server/src/lib/companion-title-match.test.ts`
- `apps/server/src/lib/companion-title-facts.ts`: loads `CompanionCandidateFacts` for one TMDb id.
- `apps/server/src/lib/companion-title-facts.test.ts`
- `apps/server/src/lib/companion-title-patron.ts`: DB reads and writes for overrides, history and region.
- `apps/server/src/lib/companion-title-resolver.ts`: caching and orchestration.
- `apps/server/src/lib/companion-title-resolver.test.ts`
- `apps/server/src/lib/companion-match-correct.ts`: moves a diary log to the right title.
- `apps/server/src/routes/companion-match.test.ts`
- `packages/db/src/migrations/0053_companion_title_override.sql`

**Server (modify)**
- `apps/server/src/lib/tmdb.ts`: lean facts calls and provider types.
- `apps/server/src/lib/companion-now-watching.ts`: `hints` schema, resolver mode, `heartbeatWithMatch`, choice view.
- `apps/server/src/lib/companion-now-watching.test.ts`
- `apps/server/src/lib/companion-now-watching-redis.ts`: builds the resolver, plus search rows with original title and year.
- `apps/server/src/lib/companion-auto-log.ts`: export the episode check-off.
- `apps/server/src/routes/companion.ts`: `match` field and three new routes.
- `packages/db/src/schema/companion.ts`, `packages/db/src/migrations/meta/_journal.json`

**Extension (create)**
- `apps/sense-companion/src/pairing/match-report.ts` (+ `.test.ts`): types and readers for `match`.
- `apps/sense-companion/src/pairing/match-fix.ts` (+ `.test.ts`): background API calls.
- `apps/sense-companion/src/presence/title-picker-view.ts` (+ `title-picker.test.ts` for the pure helpers).

**Extension (modify)**
- `src/presence/activity-log.ts`, `src/presence/shim.ts` (+ test), `src/presence/premid-globals.d.ts`, `vendor/premid-activities/types/premid/index.d.ts`, `vendor/premid-activities/websites/N/Netflix/presence.ts`
- `src/pairing/now-watching.ts`, `src/presence/logged-notice.ts`, `src/presence/autolog-error-notice.ts` (+ test), `src/presence/autolog-error-handler.ts`
- `src/presence/logged-toast-view.ts`, `src/presence/autolog-error-toast-view.ts`
- `entrypoints/background.ts`, `entrypoints/streaming.content.ts`

---

### Task 1: Pure scorer

**Files:**
- Create: `apps/server/src/lib/companion-title-match.ts`
- Test: `apps/server/src/lib/companion-title-match.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/companion-title-match.test.ts
import { describe, expect, test } from "bun:test";
import {
	type CompanionCandidateFacts,
	type CompanionMatchHint,
	companionSourceKey,
	decideCompanionMatch,
	normalizeMatchName,
	pickRowsToHydrate,
} from "./companion-title-match";

const LIVE: CompanionCandidateFacts = {
	id: 1001,
	media: "tv",
	title: "Kingdom",
	originalTitle: "킹덤",
	year: 2019,
	posterPath: "/live.jpg",
	popularity: 40,
	runtimeMin: 50,
	seasonEpisodeCounts: { "1": 6, "2": 6 },
	providerIdsByRegion: { US: [8] },
};

const ANIME: CompanionCandidateFacts = {
	id: 2002,
	media: "tv",
	title: "Kingdom",
	originalTitle: "キングダム",
	year: 2012,
	posterPath: "/anime.jpg",
	popularity: 60,
	runtimeMin: 24,
	seasonEpisodeCounts: { "1": 38, "2": 39, "3": 26, "4": 26, "5": 13 },
	providerIdsByRegion: { US: [283] },
};

function hint(over: Partial<CompanionMatchHint> = {}): CompanionMatchHint {
	return {
		provider: "netflix",
		kind: "episode",
		title: "Kingdom",
		season: 2,
		episode: 5,
		durationSec: 3000,
		...over,
	};
}

const NO_SIGNALS = { region: null, historyIds: [] } as const;

describe("normalizeMatchName", () => {
	test("drops a leading the, a trailing year and punctuation", () => {
		expect(normalizeMatchName("The Office (2005)")).toBe("office");
		expect(normalizeMatchName("Office")).toBe("office");
	});
	test("keeps non-latin letters", () => {
		expect(normalizeMatchName("킹덤")).toBe("킹덤");
	});
});

describe("companionSourceKey", () => {
	test("prefers the service title id", () => {
		expect(
			companionSourceKey({ title: "Kingdom", hints: { serviceTitleId: "80180171" } }),
		).toBe("id:80180171");
	});
	test("falls back to the normalized name", () => {
		expect(companionSourceKey({ title: "The Kingdom" })).toBe("name:kingdom");
	});
});

describe("pickRowsToHydrate", () => {
	test("hydrates only exact name rows when there are some", () => {
		const rows = [
			{ id: 1, title: "Kingdom Come" },
			{ id: 2, title: "Kingdom" },
			{ id: 3, title: "Kingdom", originalTitle: "キングダム" },
		];
		expect(pickRowsToHydrate(hint(), rows).map((r) => r.id)).toEqual([2, 3]);
	});
	test("falls back to the top three when no name matches", () => {
		const rows = [1, 2, 3, 4].map((id) => ({ id, title: `Other ${id}` }));
		expect(pickRowsToHydrate(hint(), rows).map((r) => r.id)).toEqual([1, 2, 3]);
	});
});

describe("decideCompanionMatch", () => {
	test("Kingdom S2 E5 at 50 minutes on Netflix is the live-action show", () => {
		const decision = decideCompanionMatch(hint(), [ANIME, LIVE], {
			region: "US",
			historyIds: [],
		});
		expect(decision.confident).toBe(true);
		expect(decision.match?.id).toBe(1001);
		expect(decision.alternatives.map((c) => c.tmdbId)).toEqual([2002]);
	});

	test("runtime alone separates them with no region", () => {
		const decision = decideCompanionMatch(hint(), [ANIME, LIVE], NO_SIGNALS);
		expect(decision.match?.id).toBe(1001);
	});

	test("a season the show does not have rules it out", () => {
		const decision = decideCompanionMatch(
			hint({ season: 3, episode: 1, durationSec: 1440 }),
			[ANIME, LIVE],
			NO_SIGNALS,
		);
		expect(decision.match?.id).toBe(2002);
		expect(decision.confident).toBe(true);
	});

	test("too close to call is ambiguous with alternatives", () => {
		const a = { ...LIVE, runtimeMin: null, providerIdsByRegion: {} };
		const b = { ...ANIME, runtimeMin: null, providerIdsByRegion: {}, popularity: 40 };
		const decision = decideCompanionMatch(hint({ season: 1, episode: 1 }), [a, b], NO_SIGNALS);
		expect(decision.match).toBeNull();
		expect(decision.confident).toBe(false);
		expect(decision.alternatives.map((c) => c.tmdbId).sort()).toEqual([1001, 2002]);
	});

	test("a show the patron already watches wins outright", () => {
		const decision = decideCompanionMatch(hint(), [ANIME, LIVE], {
			region: "US",
			historyIds: [2002],
		});
		expect(decision.match?.id).toBe(2002);
		expect(decision.confident).toBe(true);
	});

	test("matches on the original name", () => {
		const decision = decideCompanionMatch(hint({ title: "킹덤" }), [ANIME, LIVE], NO_SIGNALS);
		expect(decision.match?.id).toBe(1001);
		expect(decision.confident).toBe(true);
	});

	test("the service season count rules out the wrong show", () => {
		const decision = decideCompanionMatch(
			hint({ season: 1, episode: 1, durationSec: null, hints: { seasonCount: 2 } }),
			[ANIME, LIVE],
			NO_SIGNALS,
		);
		expect(decision.match?.id).toBe(1001);
	});

	test("films are separated by year", () => {
		const old: CompanionCandidateFacts = {
			id: 841, media: "movie", title: "Dune", originalTitle: "Dune", year: 1984,
			posterPath: null, popularity: 50, runtimeMin: 137,
			seasonEpisodeCounts: null, providerIdsByRegion: {},
		};
		const fresh: CompanionCandidateFacts = { ...old, id: 438631, year: 2021, runtimeMin: 155 };
		const decision = decideCompanionMatch(
			{ provider: "max", kind: "movie", title: "Dune", season: null, episode: null,
				durationSec: 155 * 60, hints: { year: 2021 } },
			[old, fresh],
			NO_SIGNALS,
		);
		expect(decision.match?.id).toBe(438631);
		expect(decision.confident).toBe(true);
	});

	test("no exact name is never confident", () => {
		const other = { ...LIVE, title: "Kingdom Come", originalTitle: null };
		const decision = decideCompanionMatch(hint(), [other], NO_SIGNALS);
		expect(decision.match).toBeNull();
		expect(decision.alternatives).toHaveLength(1);
	});
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/server && bun test src/lib/companion-title-match.test.ts`
Expected: FAIL with `Cannot find module './companion-title-match'`.

- [ ] **Step 3: Write the implementation**

```ts
// apps/server/src/lib/companion-title-match.ts
/** Pure title matching for Sense Companion. No I/O, so every rule is testable. */

export type CompanionProvider =
	| "netflix"
	| "disney"
	| "hotstar"
	| "prime"
	| "apple"
	| "max"
	| "web";

export type CompanionMatchMedia = "movie" | "tv";

/** Optional extra facts a player can send (Layer B). */
export type CompanionMatchHints = {
	serviceTitleId?: string;
	year?: number;
	originalTitle?: string;
	seasonCount?: number;
	seasonEpisodeCount?: number;
};

export type CompanionMatchHint = {
	provider: CompanionProvider;
	kind: "movie" | "episode";
	title: string;
	season: number | null;
	episode: number | null;
	durationSec: number | null;
	hints?: CompanionMatchHints;
};

/** One TMDb title with the facts the scorer needs. */
export type CompanionCandidateFacts = {
	id: number;
	media: CompanionMatchMedia;
	title: string;
	originalTitle: string | null;
	year: number | null;
	posterPath: string | null;
	popularity: number;
	/** Film runtime, or a typical episode runtime for a show. */
	runtimeMin: number | null;
	/** Season number to episode count (season 0 left out). Null for films or unknown. */
	seasonEpisodeCounts: Record<string, number> | null;
	/** Region to TMDb provider ids (flatrate, free and ads). */
	providerIdsByRegion: Record<string, number[]>;
};

export type CompanionPatronSignals = {
	region: string | null;
	historyIds: readonly number[];
};

export type CompanionMatchChoice = {
	tmdbId: number;
	media: CompanionMatchMedia;
	title: string;
	year: number | null;
	posterPath: string | null;
};

export type CompanionMatchDecision = {
	match: CompanionCandidateFacts | null;
	confident: boolean;
	alternatives: CompanionMatchChoice[];
};

/** What the resolver hands back to now-watching and the routes. */
export type CompanionResolution = CompanionMatchDecision & {
	sourceKey: string;
};

/** TMDb provider ids per reporting service. */
export const COMPANION_PROVIDER_TMDB_IDS: Record<
	Exclude<CompanionProvider, "web">,
	readonly number[]
> = {
	netflix: [8],
	disney: [337],
	prime: [9, 119],
	apple: [350],
	max: [1899, 384],
	hotstar: [122],
};

const RUNTIME_CLOSE_RATIO = 0.25;
const RUNTIME_FAR_RATIO = 0.5;
const POINTS_RUNTIME = 30;
const POINTS_PROVIDER = 25;
const POINTS_YEAR_CLOSE = 10;
const POINTS_YEAR_FAR = -20;
const POINTS_NAME_TITLE = 5;
const POPULARITY_MAX_POINTS = 10;
const CONFIDENT_LEAD = 25;
const COUNT_TOLERANCE = 1;
const MAX_ALTERNATIVES = 3;
const MAX_HYDRATE_EXACT = 4;
const MAX_HYDRATE_FALLBACK = 3;

/** Lowercase, strip accents, a trailing "(2019)", a leading "the", and punctuation. Keeps any script. */
export function normalizeMatchName(title: string): string {
	return title
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\(\d{4}\)\s*$/, "")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim()
		.replace(/^the /, "");
}

/** Key for caches and patron corrections. Service id when known, else the name. */
export function companionSourceKey(input: {
	title: string;
	hints?: Pick<CompanionMatchHints, "serviceTitleId">;
}): string {
	const id = input.hints?.serviceTitleId?.trim();
	if (id) return `id:${id}`;
	return `name:${normalizeMatchName(input.title)}`;
}

type NameMatch = "title" | "original" | null;

function wantedNames(hint: Pick<CompanionMatchHint, "title" | "hints">): string[] {
	const names = [normalizeMatchName(hint.title)];
	if (hint.hints?.originalTitle) names.push(normalizeMatchName(hint.hints.originalTitle));
	return names.filter((name) => name.length > 0);
}

function nameMatch(
	row: { title: string; originalTitle?: string | null },
	wanted: readonly string[],
): NameMatch {
	if (wanted.includes(normalizeMatchName(row.title))) return "title";
	if (row.originalTitle && wanted.includes(normalizeMatchName(row.originalTitle))) {
		return "original";
	}
	return null;
}

/** Search rows worth a detail call: exact names only when any exist, else the top few. */
export function pickRowsToHydrate<T extends { title: string; originalTitle?: string | null }>(
	hint: Pick<CompanionMatchHint, "title" | "hints">,
	rows: readonly T[],
): T[] {
	const wanted = wantedNames(hint);
	const exact = rows.filter((row) => nameMatch(row, wanted) !== null);
	if (exact.length > 0) return exact.slice(0, MAX_HYDRATE_EXACT);
	return rows.slice(0, MAX_HYDRATE_FALLBACK);
}

function seasonNumbers(counts: Record<string, number>): number[] {
	return Object.keys(counts)
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
}

/** Hard rules. False removes the candidate. */
export function candidateSurvives(
	candidate: CompanionCandidateFacts,
	hint: CompanionMatchHint,
): boolean {
	if (candidate.media !== "tv" || candidate.seasonEpisodeCounts == null) return true;
	const counts = candidate.seasonEpisodeCounts;
	const seasons = seasonNumbers(counts);
	if (seasons.length === 0) return true;
	const maxSeason = Math.max(...seasons);
	if (hint.season != null && hint.season > 0) {
		if (hint.season > maxSeason) return false;
		const inSeason = counts[String(hint.season)];
		if (inSeason != null && hint.episode != null && hint.episode > inSeason) return false;
		const reported = hint.hints?.seasonEpisodeCount;
		if (inSeason != null && reported != null && Math.abs(reported - inSeason) > COUNT_TOLERANCE) {
			return false;
		}
	}
	const reportedSeasons = hint.hints?.seasonCount;
	if (reportedSeasons != null && Math.abs(reportedSeasons - seasons.length) > COUNT_TOLERANCE) {
		return false;
	}
	return true;
}

/** Soft score. Higher is a better match. */
export function scoreCandidate(
	candidate: CompanionCandidateFacts,
	hint: CompanionMatchHint,
	signals: CompanionPatronSignals,
	matchedOn: NameMatch,
): number {
	let score = 0;
	if (candidate.runtimeMin && hint.durationSec && hint.durationSec > 0) {
		const playerMin = hint.durationSec / 60;
		const ratio = Math.abs(playerMin - candidate.runtimeMin) / candidate.runtimeMin;
		if (ratio <= RUNTIME_CLOSE_RATIO) score += POINTS_RUNTIME;
		else if (ratio > RUNTIME_FAR_RATIO) score -= POINTS_RUNTIME;
	}
	if (hint.provider !== "web" && signals.region) {
		const wanted = COMPANION_PROVIDER_TMDB_IDS[hint.provider];
		const offered = candidate.providerIdsByRegion[signals.region] ?? [];
		if (offered.some((id) => wanted.includes(id))) score += POINTS_PROVIDER;
	}
	const year = hint.hints?.year;
	if (year != null && candidate.year != null) {
		score += Math.abs(year - candidate.year) <= 1 ? POINTS_YEAR_CLOSE : POINTS_YEAR_FAR;
	}
	if (matchedOn === "title") score += POINTS_NAME_TITLE;
	score += Math.min(
		POPULARITY_MAX_POINTS,
		Math.log10(Math.max(0, candidate.popularity) + 1) * 5,
	);
	return score;
}

export function companionMatchChoice(candidate: CompanionCandidateFacts): CompanionMatchChoice {
	return {
		tmdbId: candidate.id,
		media: candidate.media,
		title: candidate.title,
		year: candidate.year,
		posterPath: candidate.posterPath,
	};
}

/** Pick one candidate, or none with alternatives when it is too close to call. */
export function decideCompanionMatch(
	hint: CompanionMatchHint,
	candidates: readonly CompanionCandidateFacts[],
	signals: CompanionPatronSignals,
): CompanionMatchDecision {
	const media: CompanionMatchMedia = hint.kind === "movie" ? "movie" : "tv";
	const wanted = wantedNames(hint);
	const ofMedia = candidates.filter((c) => c.media === media);
	const named = ofMedia
		.map((candidate) => ({ candidate, on: nameMatch(candidate, wanted) }))
		.filter((row) => row.on !== null);

	if (named.length === 0) {
		return {
			match: null,
			confident: false,
			alternatives: ofMedia.slice(0, MAX_ALTERNATIVES).map(companionMatchChoice),
		};
	}

	const survivors = named.filter((row) => candidateSurvives(row.candidate, hint));
	const scored = survivors
		.map((row) => ({
			candidate: row.candidate,
			score: scoreCandidate(row.candidate, hint, signals, row.on),
		}))
		.sort((a, b) => b.score - a.score);
	const eliminated = named
		.filter((row) => !survivors.includes(row))
		.map((row) => row.candidate);
	const ranked = [...scored.map((row) => row.candidate), ...eliminated];
	const alternativesExcept = (winner: CompanionCandidateFacts | null) =>
		ranked
			.filter((c) => c !== winner)
			.slice(0, MAX_ALTERNATIVES)
			.map(companionMatchChoice);

	const fromHistory = scored.find((row) => signals.historyIds.includes(row.candidate.id));
	if (fromHistory) {
		return {
			match: fromHistory.candidate,
			confident: true,
			alternatives: alternativesExcept(fromHistory.candidate),
		};
	}

	const [first, second] = scored;
	if (!first) return { match: null, confident: false, alternatives: alternativesExcept(null) };
	if (!second || first.score - second.score >= CONFIDENT_LEAD) {
		return { match: first.candidate, confident: true, alternatives: alternativesExcept(first.candidate) };
	}
	return { match: null, confident: false, alternatives: alternativesExcept(null) };
}
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `cd apps/server && bun test src/lib/companion-title-match.test.ts`
Expected: PASS, 15 tests.

If "runtime alone separates them with no region" fails, print both scores. The live show should land near 30 + 5 + 8 and the anime near −30 + 5 + 9. Fix the formula, not the test.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/lib/companion-title-match.ts apps/server/src/lib/companion-title-match.test.ts
git commit -m "feat(companion): score same-name title candidates" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Candidate facts from TMDb

**Files:**
- Modify: `apps/server/src/lib/tmdb.ts` (types near `TmdbProvider` at ~line 195; methods inside `tmdbApi` after `tvDetail` at ~line 465)
- Create: `apps/server/src/lib/companion-title-facts.ts`
- Test: `apps/server/src/lib/companion-title-facts.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/companion-title-facts.test.ts
import { describe, expect, test } from "bun:test";
import {
	type CompanionFactsApi,
	loadCompanionCandidateFacts,
	medianOf,
	providerIdsByRegion,
} from "./companion-title-facts";

function api(over: Partial<CompanionFactsApi> = {}): CompanionFactsApi {
	return {
		tvMatchFacts: async () => ({
			id: 1001,
			name: "Kingdom",
			original_name: "킹덤",
			first_air_date: "2019-01-25",
			poster_path: "/live.jpg",
			popularity: 40,
			episode_run_time: [],
			seasons: [
				{ id: 1, name: "Specials", poster_path: null, season_number: 0, episode_count: 1 },
				{ id: 2, name: "S1", poster_path: null, season_number: 1, episode_count: 6 },
				{ id: 3, name: "S2", poster_path: null, season_number: 2, episode_count: 6 },
			],
			"watch/providers": {
				results: {
					US: { flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: "" }] },
					KR: { ads: [{ provider_id: 99, provider_name: "Ads", logo_path: "" }] },
				},
			},
		}),
		movieMatchFacts: async () => ({
			id: 438631,
			title: "Dune",
			original_title: "Dune",
			release_date: "2021-09-15",
			poster_path: null,
			popularity: 50,
			runtime: 155,
		}),
		tvSeasonDetail: async () => ({
			episodes: [{ runtime: 48 }, { runtime: 52 }, { runtime: 55 }],
		}),
		...over,
	};
}

describe("providerIdsByRegion", () => {
	test("collects flatrate, free and ads ids per region", () => {
		expect(
			providerIdsByRegion({
				US: {
					flatrate: [{ provider_id: 8, provider_name: "", logo_path: "" }],
					buy: [{ provider_id: 2, provider_name: "", logo_path: "" }],
				},
			}),
		).toEqual({ US: [8] });
	});
});

describe("medianOf", () => {
	test("ignores zero and missing values", () => {
		expect(medianOf([0, 48, 52, 55])).toBe(52);
		expect(medianOf([])).toBeNull();
	});
});

describe("loadCompanionCandidateFacts", () => {
	test("tv: seasons, providers, and episode runtime from season 1 when the show has none", async () => {
		const facts = await loadCompanionCandidateFacts("tv", 1001, api());
		expect(facts).toEqual({
			id: 1001,
			media: "tv",
			title: "Kingdom",
			originalTitle: "킹덤",
			year: 2019,
			posterPath: "/live.jpg",
			popularity: 40,
			runtimeMin: 52,
			seasonEpisodeCounts: { "1": 6, "2": 6 },
			providerIdsByRegion: { US: [8], KR: [99] },
		});
	});

	test("tv: uses episode_run_time when TMDb has it", async () => {
		let seasonCalls = 0;
		const facts = await loadCompanionCandidateFacts(
			"tv",
			1001,
			api({
				tvMatchFacts: async () => ({
					id: 1001, name: "Kingdom", poster_path: null, episode_run_time: [45, 60],
				}),
				tvSeasonDetail: async () => {
					seasonCalls += 1;
					return { episodes: [] };
				},
			}),
		);
		expect(facts?.runtimeMin).toBe(52.5);
		expect(seasonCalls).toBe(0);
	});

	test("movie: runtime and year", async () => {
		const facts = await loadCompanionCandidateFacts("movie", 438631, api());
		expect(facts).toMatchObject({ media: "movie", year: 2021, runtimeMin: 155, seasonEpisodeCounts: null });
	});

	test("a TMDb failure returns null", async () => {
		const facts = await loadCompanionCandidateFacts(
			"tv",
			1,
			api({ tvMatchFacts: async () => { throw new Error("TMDb 500"); } }),
		);
		expect(facts).toBeNull();
	});
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/server && bun test src/lib/companion-title-facts.test.ts`
Expected: FAIL with `Cannot find module './companion-title-facts'`.

- [ ] **Step 3: Add the TMDb types and calls**

In `apps/server/src/lib/tmdb.ts`, add after the `TmdbProvider` type:

```ts
/** `watch/providers` results keyed by region (free and ads are present but were untyped). */
export type TmdbWatchProviderRegions = Record<
	string,
	{
		link?: string;
		flatrate?: TmdbProvider[];
		free?: TmdbProvider[];
		ads?: TmdbProvider[];
		rent?: TmdbProvider[];
		buy?: TmdbProvider[];
	}
>;

/** Lean `/tv/{id}` for the Companion matcher — no credits or images. */
export type TmdbTvMatchFacts = {
	id: number;
	name: string;
	original_name?: string;
	first_air_date?: string;
	poster_path: string | null;
	popularity?: number;
	episode_run_time?: number[];
	seasons?: TmdbSeasonSummary[];
	"watch/providers"?: { results: TmdbWatchProviderRegions };
};

/** Lean `/movie/{id}` for the Companion matcher. */
export type TmdbMovieMatchFacts = {
	id: number;
	title: string;
	original_title?: string;
	release_date?: string;
	poster_path: string | null;
	popularity?: number;
	runtime?: number | null;
	"watch/providers"?: { results: TmdbWatchProviderRegions };
};
```

Inside `tmdbApi`, right after `tvDetail(...)`, add:

```ts
	/** Companion matcher: seasons, runtime, and providers only. */
	tvMatchFacts(id: number, fetchOpts: TmdbFetchOptions = {}) {
		return tmdb<TmdbTvMatchFacts>(
			`/tv/${id}`,
			{ append_to_response: "watch/providers" },
			fetchOpts,
		);
	},
	/** Companion matcher: runtime, year, and providers only. */
	movieMatchFacts(id: number, fetchOpts: TmdbFetchOptions = {}) {
		return tmdb<TmdbMovieMatchFacts>(
			`/movie/${id}`,
			{ append_to_response: "watch/providers" },
			fetchOpts,
		);
	},
```

- [ ] **Step 4: Write the facts loader**

```ts
// apps/server/src/lib/companion-title-facts.ts
import type {
	CompanionCandidateFacts,
	CompanionMatchMedia,
} from "./companion-title-match";
import {
	type TmdbMovieMatchFacts,
	type TmdbTvMatchFacts,
	type TmdbWatchProviderRegions,
	tmdbApi,
} from "./tmdb";

export type CompanionFactsApi = {
	tvMatchFacts(id: number): Promise<TmdbTvMatchFacts>;
	movieMatchFacts(id: number): Promise<TmdbMovieMatchFacts>;
	tvSeasonDetail(
		id: number,
		seasonNumber: number,
	): Promise<{ episodes: { runtime?: number | null }[] }>;
};

const defaultApi: CompanionFactsApi = {
	tvMatchFacts: (id) => tmdbApi.tvMatchFacts(id),
	movieMatchFacts: (id) => tmdbApi.movieMatchFacts(id),
	tvSeasonDetail: (id, season) => tmdbApi.tvSeasonDetail(id, season),
};

/** Flatrate, free and ads ids per region. Rent and buy don't mean "on this service". */
export function providerIdsByRegion(
	results: TmdbWatchProviderRegions | undefined,
): Record<string, number[]> {
	const out: Record<string, number[]> = {};
	for (const [region, row] of Object.entries(results ?? {})) {
		const ids = [...(row.flatrate ?? []), ...(row.free ?? []), ...(row.ads ?? [])].map(
			(provider) => provider.provider_id,
		);
		if (ids.length > 0) out[region] = [...new Set(ids)];
	}
	return out;
}

export function medianOf(values: readonly (number | null | undefined)[]): number | null {
	const sorted = values
		.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0)
		.sort((a, b) => a - b);
	if (sorted.length === 0) return null;
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

function yearOf(date: string | undefined): number | null {
	const year = Number(date?.slice(0, 4));
	return Number.isInteger(year) && year > 1800 ? year : null;
}

async function tvFacts(id: number, api: CompanionFactsApi): Promise<CompanionCandidateFacts> {
	const row = await api.tvMatchFacts(id);
	const seasons = (row.seasons ?? []).filter(
		(s) => s.season_number > 0 && s.episode_count > 0,
	);
	const counts: Record<string, number> = {};
	for (const season of seasons) counts[String(season.season_number)] = season.episode_count;
	let runtimeMin = medianOf(row.episode_run_time ?? []);
	const firstSeason = seasons[0]?.season_number;
	if (runtimeMin == null && firstSeason != null) {
		try {
			const detail = await api.tvSeasonDetail(id, firstSeason);
			runtimeMin = medianOf(detail.episodes.map((e) => e.runtime));
		} catch {
			runtimeMin = null;
		}
	}
	return {
		id: row.id,
		media: "tv",
		title: row.name,
		originalTitle: row.original_name ?? null,
		year: yearOf(row.first_air_date),
		posterPath: row.poster_path ?? null,
		popularity: row.popularity ?? 0,
		runtimeMin,
		seasonEpisodeCounts: seasons.length > 0 ? counts : null,
		providerIdsByRegion: providerIdsByRegion(row["watch/providers"]?.results),
	};
}

async function movieFacts(id: number, api: CompanionFactsApi): Promise<CompanionCandidateFacts> {
	const row = await api.movieMatchFacts(id);
	return {
		id: row.id,
		media: "movie",
		title: row.title,
		originalTitle: row.original_title ?? null,
		year: yearOf(row.release_date),
		posterPath: row.poster_path ?? null,
		popularity: row.popularity ?? 0,
		runtimeMin: row.runtime && row.runtime > 0 ? row.runtime : null,
		seasonEpisodeCounts: null,
		providerIdsByRegion: providerIdsByRegion(row["watch/providers"]?.results),
	};
}

/** One TMDb title's matcher facts, or null when TMDb fails. */
export async function loadCompanionCandidateFacts(
	media: CompanionMatchMedia,
	id: number,
	api: CompanionFactsApi = defaultApi,
): Promise<CompanionCandidateFacts | null> {
	try {
		return media === "tv" ? await tvFacts(id, api) : await movieFacts(id, api);
	} catch (error) {
		console.error("[companion] title facts failed", media, id, error);
		return null;
	}
}
```

- [ ] **Step 5: Run the tests to make sure they pass**

Run: `cd apps/server && bun test src/lib/companion-title-facts.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/lib/tmdb.ts apps/server/src/lib/companion-title-facts.ts apps/server/src/lib/companion-title-facts.test.ts
git commit -m "feat(companion): load matcher facts for TMDb candidates" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Patron correction table

**Files:**
- Modify: `packages/db/src/schema/companion.ts`
- Create: `packages/db/src/migrations/0053_companion_title_override.sql`
- Modify: `packages/db/src/migrations/meta/_journal.json`

- [ ] **Step 1: Add the table to the schema**

In `packages/db/src/schema/companion.ts`, add `integer` and `primaryKey` to the `drizzle-orm/pg-core` import, then append:

```ts
/**
 * A patron's fix for a title the Companion matched wrongly or couldn't decide.
 * `source_key` is `id:{service title id}` or `name:{normalized title}`.
 */
export const companionTitleOverride = pgTable(
	"companion_title_override",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").notNull(),
		sourceKey: text("source_key").notNull(),
		media: text("media").$type<"movie" | "tv">().notNull(),
		tmdbId: integer("tmdb_id").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.provider, table.sourceKey] }),
	],
);
```

`schema/index.ts` already has `export * from "./companion"`, so nothing changes there.

- [ ] **Step 2: Write the migration**

```sql
-- packages/db/src/migrations/0053_companion_title_override.sql
CREATE TABLE IF NOT EXISTS "companion_title_override" (
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"source_key" text NOT NULL,
	"media" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "companion_title_override_user_id_provider_source_key_pk" PRIMARY KEY("user_id","provider","source_key")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "companion_title_override" ADD CONSTRAINT "companion_title_override_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
```

- [ ] **Step 3: Register it in the journal**

In `packages/db/src/migrations/meta/_journal.json`, add a comma after the `0052_steam_sync` entry, then add this entry after it:

```json
		{
			"idx": 53,
			"version": "7",
			"when": 1779204900000,
			"tag": "0053_companion_title_override",
			"breakpoints": true
		}
```

Unjournaled migrations are silently skipped (AGENTS.md), so check this step before moving on.

- [ ] **Step 4: Apply and verify**

Run: `bun run db:migrate` from the repo root. This changes the database `DATABASE_URL` points at, so confirm it's the dev database first.
Expected: the run ends without errors. Then run:
`cd packages/db && bun -e "import {db} from './src'; import {sql} from 'drizzle-orm'; console.log(await db.execute(sql\`select count(*) from companion_title_override\`))"`
Expected: a row with `count: 0` (or `"0"`).

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema/companion.ts packages/db/src/migrations/0053_companion_title_override.sql packages/db/src/migrations/meta/_journal.json
git commit -m "feat(companion): store patron title corrections" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

The journal file may already hold other people's uncommitted entries (0050–0052 show as modified). If `git diff --cached` on it shows more than your hunk, stage just your hunk with `git add -p packages/db/src/migrations/meta/_journal.json`. That needs an interactive terminal, so ask the user to run it, or commit the whole file only after asking them.

---

### Task 4: Patron reads and writes

**Files:**
- Create: `apps/server/src/lib/companion-title-patron.ts`

These are thin DB calls. They are exercised through fakes in Tasks 5 and 7 and checked for real in Task 12, so they get no unit test of their own.

- [ ] **Step 1: Write the module**

```ts
// apps/server/src/lib/companion-title-patron.ts
import { companionTitleOverride, db, log, tvWatch } from "@still/db";
import { and, eq, inArray, isNull } from "drizzle-orm";

import type { CompanionMatchMedia } from "./companion-title-match";
import { loadPatronPreferences } from "./patron-preferences";
import { readCatalogWatchRegionPrefOrNull } from "./watchlist-streaming-alerts";

export type CompanionTitleOverrideRow = {
	media: CompanionMatchMedia;
	tmdbId: number;
};

export type CompanionTitlePick = {
	provider: string;
	sourceKey: string;
	media: CompanionMatchMedia;
	tmdbId: number;
};

export async function readCompanionTitleOverride(
	userId: string,
	provider: string,
	sourceKey: string,
): Promise<CompanionTitleOverrideRow | null> {
	const [row] = await db
		.select({ media: companionTitleOverride.media, tmdbId: companionTitleOverride.tmdbId })
		.from(companionTitleOverride)
		.where(
			and(
				eq(companionTitleOverride.userId, userId),
				eq(companionTitleOverride.provider, provider),
				eq(companionTitleOverride.sourceKey, sourceKey),
			),
		)
		.limit(1);
	return row ?? null;
}

/** Insert or replace the patron's pick for this service + source key. */
export async function writeCompanionTitleOverride(
	userId: string,
	pick: CompanionTitlePick,
): Promise<void> {
	await db
		.insert(companionTitleOverride)
		.values({ userId, ...pick })
		.onConflictDoUpdate({
			target: [
				companionTitleOverride.userId,
				companionTitleOverride.provider,
				companionTitleOverride.sourceKey,
			],
			set: { media: pick.media, tmdbId: pick.tmdbId, createdAt: new Date() },
		});
}

/** Candidate ids the patron already watches (tv_watch) or has logged. */
export async function readCompanionHistoryIds(
	userId: string,
	media: CompanionMatchMedia,
	ids: readonly number[],
): Promise<number[]> {
	if (ids.length === 0) return [];
	const wanted = [...ids];
	const found = new Set<number>();
	if (media === "tv") {
		const watches = await db
			.select({ id: tvWatch.tvId })
			.from(tvWatch)
			.where(and(eq(tvWatch.userId, userId), inArray(tvWatch.tvId, wanted)));
		for (const row of watches) found.add(row.id);
		const logs = await db
			.selectDistinct({ id: log.tvId })
			.from(log)
			.where(and(eq(log.userId, userId), isNull(log.removedAt), inArray(log.tvId, wanted)));
		for (const row of logs) if (row.id != null) found.add(row.id);
	} else {
		const logs = await db
			.selectDistinct({ id: log.movieId })
			.from(log)
			.where(and(eq(log.userId, userId), isNull(log.removedAt), inArray(log.movieId, wanted)));
		for (const row of logs) if (row.id != null) found.add(row.id);
	}
	return [...found];
}

/** The region the patron chose in Settings, or null (never assume one). */
export async function readCompanionWatchRegion(userId: string): Promise<string | null> {
	return readCatalogWatchRegionPrefOrNull(await loadPatronPreferences(userId));
}
```

- [ ] **Step 2: Typecheck**

Run: `cd apps/server && bunx tsc -p tsconfig.json --noEmit 2>&1 | grep companion-title-patron`
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add apps/server/src/lib/companion-title-patron.ts
git commit -m "feat(companion): read and write patron title signals" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Resolver with caching

**Files:**
- Create: `apps/server/src/lib/companion-title-resolver.ts`
- Test: `apps/server/src/lib/companion-title-resolver.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/companion-title-resolver.test.ts
import { describe, expect, test } from "bun:test";
import { MemoryCompanionWatchingStore } from "./companion-now-watching";
import type { CompanionCandidateFacts, CompanionMatchHint } from "./companion-title-match";
import { CompanionTitleResolver } from "./companion-title-resolver";

const LIVE: CompanionCandidateFacts = {
	id: 1001, media: "tv", title: "Kingdom", originalTitle: "킹덤", year: 2019,
	posterPath: "/live.jpg", popularity: 40, runtimeMin: 50,
	seasonEpisodeCounts: { "1": 6, "2": 6 }, providerIdsByRegion: { US: [8] },
};
const ANIME: CompanionCandidateFacts = {
	id: 2002, media: "tv", title: "Kingdom", originalTitle: "キングダム", year: 2012,
	posterPath: "/anime.jpg", popularity: 60, runtimeMin: 24,
	seasonEpisodeCounts: { "1": 38, "2": 39 }, providerIdsByRegion: {},
};
const HINT: CompanionMatchHint = {
	provider: "netflix", kind: "episode", title: "Kingdom",
	season: 2, episode: 5, durationSec: 3000,
};

function harness(opts: { override?: { media: "tv"; tmdbId: number } | null; search?: () => Promise<{ id: number; title: string }[]> } = {}) {
	let now = Date.parse("2026-11-27T00:00:00.000Z");
	const calls = { search: 0, facts: 0, override: 0, history: 0, region: 0 };
	const byId = new Map([[1001, LIVE], [2002, ANIME]]);
	const resolver = new CompanionTitleResolver({
		store: new MemoryCompanionWatchingStore(),
		search: async () => {
			calls.search += 1;
			return opts.search ? opts.search() : [{ id: 2002, title: "Kingdom" }, { id: 1001, title: "Kingdom" }];
		},
		facts: async (_media, id) => {
			calls.facts += 1;
			return byId.get(id) ?? null;
		},
		readOverride: async () => {
			calls.override += 1;
			return opts.override ?? null;
		},
		readHistoryIds: async () => {
			calls.history += 1;
			return [];
		},
		readRegion: async () => {
			calls.region += 1;
			return "US";
		},
		now: () => now,
	});
	return { resolver, calls, advance: (ms: number) => { now += ms; } };
}

describe("CompanionTitleResolver", () => {
	test("resolves Kingdom to the live-action show and caches the work", async () => {
		const { resolver, calls } = harness();
		const first = await resolver.resolve("usr_1", HINT);
		expect(first.match?.id).toBe(1001);
		expect(first.confident).toBe(true);
		expect(first.sourceKey).toBe("name:kingdom");
		await resolver.resolve("usr_1", { ...HINT, episode: 6 });
		expect(calls).toEqual({ search: 1, facts: 2, override: 1, history: 1, region: 1 });
	});

	test("a patron override skips search", async () => {
		const { resolver, calls } = harness({ override: { media: "tv", tmdbId: 2002 } });
		const result = await resolver.resolve("usr_1", HINT);
		expect(result.match?.id).toBe(2002);
		expect(result.confident).toBe(true);
		expect(calls.search).toBe(0);
	});

	test("forget makes the next resolve read the override again", async () => {
		const { resolver, calls } = harness();
		await resolver.resolve("usr_1", HINT);
		await resolver.forget("usr_1", "netflix", "episode", "name:kingdom");
		await resolver.resolve("usr_1", HINT);
		expect(calls.override).toBe(2);
		expect(calls.search).toBe(1);
	});

	test("an empty search is retried after ten minutes", async () => {
		const { resolver, calls, advance } = harness({ search: async () => [] });
		const result = await resolver.resolve("usr_1", HINT);
		expect(result.match).toBeNull();
		advance(5 * 60_000);
		await resolver.resolve("usr_2", HINT);
		expect(calls.search).toBe(1);
		advance(6 * 60_000);
		await resolver.resolve("usr_3", HINT);
		expect(calls.search).toBe(2);
	});

	test("the service title id is part of the cache key", async () => {
		const { resolver } = harness();
		const result = await resolver.resolve("usr_1", { ...HINT, hints: { serviceTitleId: "80180171" } });
		expect(result.sourceKey).toBe("id:80180171");
	});
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/server && bun test src/lib/companion-title-resolver.test.ts`
Expected: FAIL with `Cannot find module './companion-title-resolver'`.

- [ ] **Step 3: Write the resolver**

```ts
// apps/server/src/lib/companion-title-resolver.ts
import type {
	CompanionMatchCandidate,
	CompanionWatchingStore,
} from "./companion-now-watching";
import {
	type CompanionCandidateFacts,
	type CompanionMatchHint,
	type CompanionMatchMedia,
	type CompanionResolution,
	companionSourceKey,
	decideCompanionMatch,
	normalizeMatchName,
	pickRowsToHydrate,
} from "./companion-title-match";
import type { CompanionTitleOverrideRow } from "./companion-title-patron";

const SHORTLIST_PREFIX = "sense:companion:match:v2:";
const PATRON_PREFIX = "sense:companion:match-user:v2:";
const FACTS_PREFIX = "sense:companion:facts:v1:";

export const COMPANION_SHORTLIST_TTL_MS = 24 * 60 * 60 * 1000;
export const COMPANION_SHORTLIST_RETRY_TTL_MS = 10 * 60 * 1000;
export const COMPANION_PATRON_MATCH_TTL_MS = 6 * 60 * 60 * 1000;
export const COMPANION_FACTS_TTL_MS = 24 * 60 * 60 * 1000;

export type CompanionResolverDeps = {
	store: CompanionWatchingStore;
	search: (input: { kind: "movie" | "episode"; title: string }) => Promise<CompanionMatchCandidate[]>;
	facts: (media: CompanionMatchMedia, id: number) => Promise<CompanionCandidateFacts | null>;
	readOverride: (userId: string, provider: string, sourceKey: string) => Promise<CompanionTitleOverrideRow | null>;
	readHistoryIds: (userId: string, media: CompanionMatchMedia, ids: readonly number[]) => Promise<number[]>;
	readRegion: (userId: string) => Promise<string | null>;
	now?: () => number;
};

/** The Neon-backed part, cached per patron so heartbeats stay on Redis. */
type PatronSignals = {
	override: CompanionTitleOverrideRow | null;
	historyIds: number[];
	region: string | null;
};

function parseJson<T>(raw: string | null): T | null {
	if (raw == null) return null;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return null;
	}
}

export class CompanionTitleResolver {
	private readonly now: () => number;

	constructor(private readonly deps: CompanionResolverDeps) {
		this.now = deps.now ?? Date.now;
	}

	async resolve(userId: string, hint: CompanionMatchHint): Promise<CompanionResolution> {
		const sourceKey = companionSourceKey(hint);
		const media: CompanionMatchMedia = hint.kind === "movie" ? "movie" : "tv";
		const patronKey = this.patronKey(userId, hint.provider, hint.kind, sourceKey);
		let patron = parseJson<PatronSignals>(await this.deps.store.get(patronKey, this.now()));

		if (!patron) {
			const override = await this.deps.readOverride(userId, hint.provider, sourceKey);
			if (override) {
				patron = { override, historyIds: [], region: null };
			} else {
				const shortlist = await this.shortlist(hint, sourceKey);
				const ids = shortlist.map((c) => c.id);
				const historyIds = await this.deps.readHistoryIds(userId, media, ids);
				const region = await this.deps.readRegion(userId);
				patron = { override: null, historyIds, region };
			}
			await this.deps.store.set(patronKey, JSON.stringify(patron), this.now() + COMPANION_PATRON_MATCH_TTL_MS);
		}

		if (patron.override) {
			const facts = await this.cachedFacts(patron.override.media, patron.override.tmdbId);
			return {
				sourceKey,
				confident: true,
				alternatives: [],
				match: facts ?? {
					id: patron.override.tmdbId,
					media: patron.override.media,
					title: hint.title,
					originalTitle: null,
					year: null,
					posterPath: null,
					popularity: 0,
					runtimeMin: null,
					seasonEpisodeCounts: null,
					providerIdsByRegion: {},
				},
			};
		}

		const shortlist = await this.shortlist(hint, sourceKey);
		const decision = decideCompanionMatch(hint, shortlist, {
			region: patron.region,
			historyIds: patron.historyIds,
		});
		return { ...decision, sourceKey };
	}

	/** Drop the patron cache after a correction, so the next heartbeat reads it. */
	async forget(userId: string, provider: string, kind: "movie" | "episode", sourceKey: string): Promise<void> {
		await this.deps.store.del(this.patronKey(userId, provider, kind, sourceKey));
	}

	private patronKey(userId: string, provider: string, kind: string, sourceKey: string): string {
		return `${PATRON_PREFIX}${userId}:${provider}:${kind}:${sourceKey}`;
	}

	private async shortlist(hint: CompanionMatchHint, sourceKey: string): Promise<CompanionCandidateFacts[]> {
		const key = `${SHORTLIST_PREFIX}${hint.provider}:${hint.kind}:${sourceKey}:${hint.hints?.year ?? "-"}`;
		const cached = parseJson<CompanionCandidateFacts[]>(await this.deps.store.get(key, this.now()));
		if (cached) return cached;

		const rows = await this.deps.search({ kind: hint.kind, title: hint.title });
		const toHydrate = pickRowsToHydrate(hint, rows);
		const media: CompanionMatchMedia = hint.kind === "movie" ? "movie" : "tv";
		const hydrated: CompanionCandidateFacts[] = [];
		for (const row of toHydrate) {
			const facts = await this.cachedFacts(media, row.id);
			if (facts) hydrated.push(facts);
		}
		const wanted = normalizeMatchName(hint.title);
		const anyExact = hydrated.some(
			(c) => normalizeMatchName(c.title) === wanted || normalizeMatchName(c.originalTitle ?? "") === wanted,
		);
		const ttl = anyExact ? COMPANION_SHORTLIST_TTL_MS : COMPANION_SHORTLIST_RETRY_TTL_MS;
		await this.deps.store.set(key, JSON.stringify(hydrated), this.now() + ttl);
		return hydrated;
	}

	private async cachedFacts(media: CompanionMatchMedia, id: number): Promise<CompanionCandidateFacts | null> {
		const key = `${FACTS_PREFIX}${media}:${id}`;
		const cached = parseJson<CompanionCandidateFacts>(await this.deps.store.get(key, this.now()));
		if (cached) return cached;
		const facts = await this.deps.facts(media, id);
		// Failures are not cached: the next heartbeat tries TMDb again.
		if (facts) await this.deps.store.set(key, JSON.stringify(facts), this.now() + COMPANION_FACTS_TTL_MS);
		return facts;
	}
}
```

Hydration is sequential on purpose. At most 4 TMDb calls run, and only on a cache miss.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `cd apps/server && bun test src/lib/companion-title-resolver.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/lib/companion-title-resolver.ts apps/server/src/lib/companion-title-resolver.test.ts
git commit -m "feat(companion): resolve titles with per-patron signals and caching" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Use the resolver in now-watching

**Files:**
- Modify: `apps/server/src/lib/companion-now-watching.ts`
- Modify: `apps/server/src/lib/companion-now-watching-redis.ts`
- Test: `apps/server/src/lib/companion-now-watching.test.ts`

The constructor keeps accepting a plain search function, so the old name-only path and its tests still work. Production passes a resolver.

- [ ] **Step 1: Write the failing tests** (append to `companion-now-watching.test.ts`)

```ts
import type { CompanionResolution } from "./companion-title-match";

describe("resolver mode", () => {
	function resolverReturning(resolution: CompanionResolution) {
		const calls: unknown[] = [];
		return {
			calls,
			resolver: {
				async resolve(userId: string, hint: unknown) {
					calls.push({ userId, hint });
					return resolution;
				},
				async forget() {},
			},
		};
	}

	test("an ambiguous title has no TMDb id and reports the choices", async () => {
		const { resolver } = resolverReturning({
			match: null,
			confident: false,
			sourceKey: "name:kingdom",
			alternatives: [
				{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterPath: "/live.jpg" },
			],
		});
		const watching = new CompanionNowWatching(new MemoryCompanionWatchingStore(), resolver);
		const result = await watching.heartbeatWithMatch(USER_ID, {
			media: { ...STRANGER, title: "Kingdom" },
			paused: false,
		});
		expect(result.view?.tmdbId).toBeNull();
		expect(result.view?.title).toBe("Kingdom");
		expect(result.resolution?.alternatives).toHaveLength(1);
	});

	test("passes hints through to the resolver", async () => {
		const { resolver, calls } = resolverReturning({
			match: {
				id: 1001, media: "tv", title: "Kingdom", originalTitle: null, year: 2019,
				posterPath: "/live.jpg", popularity: 1, runtimeMin: 50,
				seasonEpisodeCounts: null, providerIdsByRegion: {},
			},
			confident: true,
			sourceKey: "id:80180171",
			alternatives: [],
		});
		const watching = new CompanionNowWatching(new MemoryCompanionWatchingStore(), resolver);
		const result = await watching.heartbeatWithMatch(USER_ID, {
			media: { ...STRANGER, title: "Kingdom", hints: { serviceTitleId: "80180171" } },
			paused: false,
		});
		expect(result.view?.tmdbId).toBe(1001);
		expect(result.view?.href).toBe("/tv/1001");
		expect(calls[0]).toMatchObject({
			userId: USER_ID,
			hint: { provider: "netflix", title: "Kingdom", hints: { serviceTitleId: "80180171" } },
		});
	});

	test("heartbeat() still returns just the view", async () => {
		const { resolver } = resolverReturning({
			match: null, confident: false, sourceKey: "name:x", alternatives: [],
		});
		const watching = new CompanionNowWatching(new MemoryCompanionWatchingStore(), resolver);
		const view = await watching.heartbeat(USER_ID, { media: STRANGER, paused: false });
		expect(view?.title).toBe("Stranger Things");
	});

	test("the body schema accepts hints and rejects a long service id", () => {
		const ok = companionNowWatchingBody.safeParse({
			media: { ...STRANGER, hints: { serviceTitleId: "80180171", seasonCount: 2 } },
		});
		expect(ok.success).toBe(true);
		const bad = companionNowWatchingBody.safeParse({
			media: { ...STRANGER, hints: { serviceTitleId: "x".repeat(65) } },
		});
		expect(bad.success).toBe(false);
	});
});
```

Add `companionNowWatchingBody` to the existing import from `./companion-now-watching` at the top of the test file.

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/server && bun test src/lib/companion-now-watching.test.ts`
Expected: FAIL, `heartbeatWithMatch is not a function`.

- [ ] **Step 3: Change `companion-now-watching.ts`**

3a. Add the imports at the top:

```ts
import type {
	CompanionMatchChoice,
	CompanionMatchHint,
	CompanionResolution,
} from "./companion-title-match";
```

3b. Inside `media: z.object({ … })`, after `episodeTitle`, add:

```ts
			/** Optional facts from the player that make same-name titles tell apart. */
			hints: z
				.object({
					serviceTitleId: z.string().trim().min(1).max(64).optional(),
					year: z.number().int().min(1870).max(2100).optional(),
					originalTitle: z.string().trim().min(1).max(300).optional(),
					seasonCount: z.number().int().min(1).max(500).optional(),
					seasonEpisodeCount: z.number().int().min(1).max(5000).optional(),
				})
				.optional(),
```

3c. Widen `CompanionMatchCandidate` so search rows can carry what the matcher and the picker use:

```ts
export type CompanionMatchCandidate = {
	id: number;
	title: string;
	posterPath?: string | null;
	originalTitle?: string | null;
	year?: number | null;
};
```

3d. After `CompanionTitleSearch`, add:

```ts
/** What the heartbeat uses when it gets a resolver instead of a plain search. */
export interface CompanionTitleResolving {
	resolve(userId: string, hint: CompanionMatchHint): Promise<CompanionResolution>;
	forget(userId: string, provider: string, kind: "movie" | "episode", sourceKey: string): Promise<void>;
}

export type CompanionHeartbeatResult = {
	view: CompanionNowWatchingView | null;
	/** Null in name-only mode and when nothing is playing. */
	resolution: CompanionResolution | null;
};

/** Choice as the extension picker shows it. */
export type CompanionMatchChoiceView = Omit<CompanionMatchChoice, "posterPath"> & {
	posterUrl: string | null;
};

export function companionMatchChoiceView(choice: CompanionMatchChoice): CompanionMatchChoiceView {
	return {
		tmdbId: choice.tmdbId,
		media: choice.media,
		title: choice.title,
		year: choice.year,
		posterUrl: companionPosterUrl(choice.posterPath),
	};
}
```

`companionPosterUrl` is declared lower in the file. That's fine, because function declarations are hoisted.

3e. Replace the constructor:

```ts
	private readonly search: CompanionTitleSearch | null;
	private readonly resolver: CompanionTitleResolving | null;

	constructor(
		private readonly store: CompanionWatchingStore,
		lookup: CompanionTitleSearch | CompanionTitleResolving,
		options: { now?: () => number } = {},
	) {
		this.now = options.now ?? Date.now;
		this.search = typeof lookup === "function" ? lookup : null;
		this.resolver = typeof lookup === "function" ? null : lookup;
	}
```

Also delete the old `private readonly search: CompanionTitleSearch,` constructor parameter.

3f. Rename the existing `async heartbeat(...)` to `async heartbeatWithMatch(...)` with return type `Promise<CompanionHeartbeatResult>`. Then make these edits inside it:
- Every `return null;` becomes `return { view: null, resolution: null };`.
- Every `return existing.payload;` becomes `return { view: existing.payload, resolution: null };`.
- Replace `const view = await this.buildView(body, now);` with:

```ts
		const built = await this.buildView(userId, body, now);
		const view = built?.view ?? null;
		const resolution = built?.resolution ?? null;
```

- Every remaining `return view;` becomes `return { view, resolution };`.

Then add the wrapper above it:

```ts
	async heartbeat(
		userId: string,
		body: CompanionNowWatchingBody,
		deviceId?: string,
	): Promise<CompanionNowWatchingView | null> {
		return (await this.heartbeatWithMatch(userId, body, deviceId)).view;
	}
```

3g. Replace `buildView` with:

```ts
	/** Match TMDb and shape the payload the profile row and auto-log share. */
	private async buildView(
		userId: string,
		body: CompanionNowWatchingBody,
		now: number,
	): Promise<{ view: CompanionNowWatchingView; resolution: CompanionResolution | null } | null> {
		const media = body.media;
		if (!media) return null;
		let resolution: CompanionResolution | null = null;
		let matched: CompanionMatchCandidate | null;
		if (this.resolver) {
			resolution = await this.resolver.resolve(userId, {
				provider: media.provider,
				kind: media.kind,
				title: media.title,
				season: media.season,
				episode: media.episode,
				durationSec: media.durationSec,
				...(media.hints ? { hints: media.hints } : {}),
			});
			matched = resolution.match
				? { id: resolution.match.id, title: resolution.match.title, posterPath: resolution.match.posterPath }
				: null;
		} else {
			matched = await this.matchTitle(media.kind, media.title, now);
		}
		const profileKind = media.kind === "movie" ? "movie" : "tv";
		const posterUrl = companionPosterUrl(matched?.posterPath);
		const episodeTitle =
			media.kind === "episode"
				? await resolveCompanionEpisodeTitle({
						tmdbId: matched?.id ?? null,
						season: media.season,
						episode: media.episode,
						episodeTitle: media.episodeTitle,
					})
				: null;
		const view: CompanionNowWatchingView = {
			title: matched?.title ?? media.title,
			provider: media.provider,
			kind: profileKind,
			tmdbId: matched?.id ?? null,
			href: matched ? companionWatchHref(profileKind, matched.id) : null,
			season: media.season,
			episode: media.episode,
			...(episodeTitle ? { episodeTitle } : {}),
			positionSec: media.positionSec,
			durationSec: media.durationSec,
			paused: body.paused === true,
			updatedAt: new Date(now).toISOString(),
			...(posterUrl ? { posterUrl } : {}),
			...(media.provider === "web" && media.serviceLabel
				? { serviceLabel: media.serviceLabel }
				: {}),
		};
		return { view, resolution };
	}
```

3h. In `matchTitle`, change `await this.search({ kind, title })` to `await (this.search ?? (async () => []))({ kind, title })`.

- [ ] **Step 4: Build the resolver in the Redis factory**

In `companion-now-watching-redis.ts`:

4a. Map original title and year in `searchCompanionTitles`:

```ts
				case "movie": {
					const page = await tmdbApi.searchMovies(input.title);
					return page.results.map((row) => ({
						id: row.id,
						title: row.title,
						originalTitle: row.original_title ?? null,
						year: Number(row.release_date?.slice(0, 4)) || null,
						posterPath: row.poster_path,
					}));
				}
				case "episode": {
					const page = await tmdbApi.searchTv(input.title);
					return page.results.map((row) => ({
						id: row.id,
						title: row.name,
						originalTitle: row.original_name ?? null,
						year: Number(row.first_air_date?.slice(0, 4)) || null,
						posterPath: row.poster_path,
					}));
				}
```

4b. Replace `createCompanionNowWatching` with a factory that also returns the resolver:

```ts
import { loadCompanionCandidateFacts } from "./companion-title-facts";
import {
	readCompanionHistoryIds,
	readCompanionTitleOverride,
	readCompanionWatchRegion,
} from "./companion-title-patron";
import { CompanionTitleResolver } from "./companion-title-resolver";

const redisBackedStore: CompanionWatchingStore = {
	async get(key, now) {
		const redis = await cacheRedis();
		return companionWatchingStore(redis, devMemory).get(key, now);
	},
	async set(key, value, expiresAt) {
		const redis = await cacheRedis();
		return companionWatchingStore(redis, devMemory).set(key, value, expiresAt);
	},
	async del(key) {
		const redis = await cacheRedis();
		return companionWatchingStore(redis, devMemory).del(key);
	},
};

/** Production watcher and matcher. Heartbeats never write Neon. */
export function createCompanionMatching(): {
	watching: CompanionNowWatching;
	resolver: CompanionTitleResolver;
} {
	const resolver = new CompanionTitleResolver({
		store: redisBackedStore,
		search: searchCompanionTitles,
		facts: (media, id) => loadCompanionCandidateFacts(media, id),
		readOverride: readCompanionTitleOverride,
		readHistoryIds: readCompanionHistoryIds,
		readRegion: readCompanionWatchRegion,
	});
	return { watching: new CompanionNowWatching(redisBackedStore, resolver), resolver };
}
```

`devMemory` must be declared before `redisBackedStore`. Move the `const devMemory = …` line up if needed. Then `grep -rn "createCompanionNowWatching" apps/server/src --include=*.ts`. The only caller is `routes/companion.ts`, which Task 8 updates.

- [ ] **Step 5: Run the tests**

Run: `cd apps/server && bun test src/lib/companion-now-watching.test.ts src/routes/companion-now-watching.test.ts`
Expected: PASS. Both the old name-only tests and the 4 new ones pass. If `routes/companion.ts` fails on the import, temporarily keep an alias `export const createCompanionNowWatching = () => createCompanionMatching().watching;`, and remove it in Task 8.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/lib/companion-now-watching.ts apps/server/src/lib/companion-now-watching.test.ts apps/server/src/lib/companion-now-watching-redis.ts
git commit -m "feat(companion): match heartbeats through the title resolver" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Correct a logged title (server logic)

**Files:**
- Modify: `apps/server/src/lib/companion-auto-log.ts` (export the episode check-off)
- Create: `apps/server/src/lib/companion-match-correct.ts`

The route test in Task 8 injects a fake, and the real DB path is checked by hand in Task 12. This logic writes several tables in sequence.

- [ ] **Step 1: Export the episode check-off**

In `companion-auto-log.ts`, rename `async function markCompanionEpisode(` to `export async function markCompanionEpisodeWatched(`, and update its one call site inside `writeCompanionAutoLog` (`seriesFinale = await markCompanionEpisodeWatched(`).

- [ ] **Step 2: Write the correction module**

```ts
// apps/server/src/lib/companion-match-correct.ts
import { db, log, movie, tv, tvWatch, tvWatchEpisode } from "@still/db";
import { and, eq, gte, isNull, ne } from "drizzle-orm";

import { markCompanionEpisodeWatched } from "./companion-auto-log";
import { type CompanionTitlePick, writeCompanionTitleOverride } from "./companion-title-patron";
import { ensureMovieCached } from "./ensure-movie-cached";
import { invalidateCommunityStatsForDiaryLog } from "./listing-community-stats-cache";
import { recomputeUserTasteSignature } from "./recompute-user-taste-signature";
import { getTmdbLanguageForUser } from "./tmdb-poster-language";
import { ensureTvCached } from "./tv-cache";
import { reconcileTvWatchProgress } from "./tv-watch-progress-sync";

/** Only fresh Companion logs can be moved from the toast. Older ones are fixed on the web. */
export const COMPANION_CORRECT_WINDOW_MS = 24 * 60 * 60 * 1000;

export type CompanionCorrectInput = CompanionTitlePick & { logId: string };

export type CompanionCorrectResult =
	| { status: "ok"; title: string }
	| { status: "not_found" | "kind_mismatch" | "cache_failed" };

async function cachedTitle(media: "movie" | "tv", tmdbId: number): Promise<string | null> {
	if (media === "movie") {
		try {
			await ensureMovieCached(tmdbId);
		} catch (error) {
			console.error("[companion] correct: movie cache failed", error);
			return null;
		}
		const [row] = await db.select({ title: movie.title }).from(movie).where(eq(movie.tmdbId, tmdbId)).limit(1);
		return row?.title ?? null;
	}
	if (!(await ensureTvCached(tmdbId))) return null;
	const [row] = await db.select({ title: tv.title }).from(tv).where(eq(tv.tmdbId, tmdbId)).limit(1);
	return row?.title ?? null;
}

/**
 * Take the episode off the wrong show unless another live log covers it.
 * Drop the wrong show's tv_watch row when the move leaves it empty.
 */
async function uncheckWrongShow(
	userId: string,
	tvId: number,
	season: number,
	episode: number,
	movedLogId: string,
): Promise<void> {
	const [other] = await db
		.select({ id: log.id })
		.from(log)
		.where(
			and(
				eq(log.userId, userId),
				eq(log.tvId, tvId),
				eq(log.logScope, "episode"),
				eq(log.seasonNumber, season),
				eq(log.episodeNumber, episode),
				isNull(log.removedAt),
				ne(log.id, movedLogId),
			),
		)
		.limit(1);
	if (other) return;
	const [watch] = await db
		.select()
		.from(tvWatch)
		.where(and(eq(tvWatch.userId, userId), eq(tvWatch.tvId, tvId)))
		.limit(1);
	if (!watch) return;
	await db
		.delete(tvWatchEpisode)
		.where(
			and(
				eq(tvWatchEpisode.tvWatchId, watch.id),
				eq(tvWatchEpisode.seasonNumber, season),
				eq(tvWatchEpisode.episodeNumber, episode),
			),
		);
	const [remainingEpisode] = await db
		.select({ s: tvWatchEpisode.seasonNumber })
		.from(tvWatchEpisode)
		.where(eq(tvWatchEpisode.tvWatchId, watch.id))
		.limit(1);
	const [remainingLog] = await db
		.select({ id: log.id })
		.from(log)
		.where(and(eq(log.userId, userId), eq(log.tvId, tvId), isNull(log.removedAt)))
		.limit(1);
	if (!remainingEpisode && !remainingLog) {
		await db.delete(tvWatch).where(eq(tvWatch.id, watch.id));
		return;
	}
	await reconcileTvWatchProgress(watch, await getTmdbLanguageForUser(userId));
}

/** Move a fresh Companion log to the title the patron picked, and remember the pick. */
export async function correctCompanionMatch(
	userId: string,
	input: CompanionCorrectInput,
): Promise<CompanionCorrectResult> {
	const since = new Date(Date.now() - COMPANION_CORRECT_WINDOW_MS);
	const [row] = await db
		.select({
			id: log.id,
			movieId: log.movieId,
			tvId: log.tvId,
			logScope: log.logScope,
			seasonNumber: log.seasonNumber,
			episodeNumber: log.episodeNumber,
		})
		.from(log)
		.where(
			and(
				eq(log.id, input.logId),
				eq(log.userId, userId),
				isNull(log.removedAt),
				gte(log.createdAt, since),
			),
		)
		.limit(1);
	if (!row) return { status: "not_found" };

	const fromMedia = row.movieId != null ? "movie" : "tv";
	if (fromMedia !== input.media) return { status: "kind_mismatch" };
	const season = row.seasonNumber;
	const episode = row.episodeNumber;
	if (input.media === "tv" && (row.logScope !== "episode" || season == null || episode == null)) {
		return { status: "kind_mismatch" };
	}

	const title = await cachedTitle(input.media, input.tmdbId);
	if (title == null) return { status: "cache_failed" };

	await writeCompanionTitleOverride(userId, {
		provider: input.provider,
		sourceKey: input.sourceKey,
		media: input.media,
		tmdbId: input.tmdbId,
	});

	const fromId = (row.movieId ?? row.tvId) as number;
	if (fromId === input.tmdbId) return { status: "ok", title };

	await db
		.update(log)
		.set(input.media === "movie" ? { movieId: input.tmdbId } : { tvId: input.tmdbId })
		.where(eq(log.id, row.id));

	if (input.media === "tv" && season != null && episode != null) {
		try {
			await markCompanionEpisodeWatched(userId, input.tmdbId, season, episode);
			await uncheckWrongShow(userId, fromId, season, episode, row.id);
		} catch (error) {
			console.error("[companion] correct: episode move failed", error);
		}
	}

	await invalidateCommunityStatsForDiaryLog(
		input.media === "movie" ? { movieId: fromId, tvId: null } : { movieId: null, tvId: fromId },
	).catch(() => {});
	await invalidateCommunityStatsForDiaryLog(
		input.media === "movie" ? { movieId: input.tmdbId, tvId: null } : { movieId: null, tvId: input.tmdbId },
	).catch(() => {});
	void recomputeUserTasteSignature(userId).catch((error: unknown) => {
		console.error("[companion] correct: taste recompute failed", error);
	});
	return { status: "ok", title };
}
```

- [ ] **Step 3: Typecheck and rerun the auto-log tests**

Run: `cd apps/server && bunx tsc -p tsconfig.json --noEmit 2>&1 | grep -E "companion-(match-correct|auto-log)"` (expect no output), then `bun test src/lib/companion-auto-log`.
Expected: no type errors in these files, and the existing auto-log tests PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/server/src/lib/companion-auto-log.ts apps/server/src/lib/companion-match-correct.ts
git commit -m "feat(companion): move a wrong Companion log to the picked title" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Routes: match report, search, confirm, correct

**Files:**
- Modify: `apps/server/src/routes/companion.ts`
- Test: `apps/server/src/routes/companion-match.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/routes/companion-match.test.ts
import { describe, expect, test } from "bun:test";
import {
	CompanionNowWatching,
	MemoryCompanionWatchingStore,
} from "../lib/companion-now-watching";
import { MemoryCompanionPairingStore } from "../lib/companion-pairing";
import type { CompanionResolution } from "../lib/companion-title-match";
import { buildCompanionRoute } from "./companion";

const USER_ID = "usr_match";
const NOW = Date.parse("2026-11-27T00:00:00.000Z");

const AMBIGUOUS: CompanionResolution = {
	match: null,
	confident: false,
	sourceKey: "name:kingdom",
	alternatives: [
		{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterPath: "/live.jpg" },
		{ tmdbId: 2002, media: "tv", title: "Kingdom", year: 2012, posterPath: null },
	],
};

function makeApp() {
	const forgotten: unknown[] = [];
	const overrides: unknown[] = [];
	const corrections: unknown[] = [];
	const resolver = {
		resolve: async () => AMBIGUOUS,
		forget: async (...args: unknown[]) => {
			forgotten.push(args);
		},
	};
	const app = buildCompanionRoute({
		deriveUser: () => ({ id: USER_ID }),
		store: new MemoryCompanionPairingStore(),
		watching: new CompanionNowWatching(new MemoryCompanionWatchingStore(), resolver, { now: () => NOW }),
		resolver,
		now: () => NOW,
		randomCode: () => "AB12CD34",
		randomToken: () => "device-token-plain",
		randomId: () => "dev_1",
		rateLimitHit: () => ({ ok: true, remaining: 1, resetAt: 0 }),
		searchTitles: async () => [
			{ id: 1001, title: "Kingdom", year: 2019, posterPath: "/live.jpg" },
		],
		writeOverride: async (userId, pick) => {
			overrides.push({ userId, pick });
		},
		correctMatch: async (userId, input) => {
			corrections.push({ userId, input });
			return input.logId === "log_missing"
				? { status: "not_found" as const }
				: { status: "ok" as const, title: "Kingdom" };
		},
	});
	return { app, forgotten, overrides, corrections };
}

async function pair(app: ReturnType<typeof makeApp>["app"]): Promise<string> {
	await app.handle(new Request("http://test/api/me/companion/pair", { method: "POST" }));
	const exchanged = await app.handle(
		new Request("http://test/api/companion/token", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ code: "AB12-CD34" }),
		}),
	);
	return ((await exchanged.json()) as { token: string }).token;
}

function post(path: string, token: string, body: unknown): Request {
	return new Request(`http://test${path}`, {
		method: "POST",
		headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
		body: JSON.stringify(body),
	});
}

const PICK = { provider: "netflix", sourceKey: "name:kingdom", media: "tv", tmdbId: 1001 };

describe("companion match routes", () => {
	test("the heartbeat reports the choices when the title is ambiguous", async () => {
		const { app } = makeApp();
		const token = await pair(app);
		const res = await app.handle(
			post("/api/companion/now-watching", token, {
				paused: false,
				media: {
					provider: "netflix", kind: "episode", title: "Kingdom",
					season: 2, episode: 5, positionSec: 10, durationSec: 3000,
				},
			}),
		);
		const body = (await res.json()) as {
			match: { sourceKey: string; confident: boolean; alternatives: { posterUrl: string | null }[] };
			autoLog: { reason?: string };
		};
		expect(body.match.sourceKey).toBe("name:kingdom");
		expect(body.match.confident).toBe(false);
		expect(body.match.alternatives[0]?.posterUrl).toBe("https://image.tmdb.org/t/p/w342/live.jpg");
		expect(body.autoLog.reason).toBe("no_match");
	});

	test("title search returns picker choices", async () => {
		const { app } = makeApp();
		const token = await pair(app);
		const res = await app.handle(
			new Request("http://test/api/companion/title-search?kind=tv&q=Kingdom", {
				headers: { authorization: `Bearer ${token}` },
			}),
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			choices: [
				{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: "https://image.tmdb.org/t/p/w342/live.jpg" },
			],
		});
	});

	test("title search rejects an empty query", async () => {
		const { app } = makeApp();
		const token = await pair(app);
		const res = await app.handle(
			new Request("http://test/api/companion/title-search?kind=tv&q=", {
				headers: { authorization: `Bearer ${token}` },
			}),
		);
		expect(res.status).toBe(400);
	});

	test("confirm writes the override and forgets the patron cache", async () => {
		const { app, overrides, forgotten } = makeApp();
		const token = await pair(app);
		const res = await app.handle(post("/api/companion/confirm-match", token, PICK));
		expect(res.status).toBe(200);
		expect(overrides).toEqual([{ userId: USER_ID, pick: PICK }]);
		expect(forgotten).toEqual([[USER_ID, "netflix", "episode", "name:kingdom"]]);
	});

	test("correct moves the log and forgets the cache", async () => {
		const { app, corrections, forgotten } = makeApp();
		const token = await pair(app);
		const res = await app.handle(post("/api/companion/correct-match", token, { ...PICK, logId: "log_1" }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, title: "Kingdom" });
		expect(corrections).toHaveLength(1);
		expect(forgotten).toHaveLength(1);
	});

	test("correct is 404 for a log that is not the patron's", async () => {
		const { app, forgotten } = makeApp();
		const token = await pair(app);
		const res = await app.handle(post("/api/companion/correct-match", token, { ...PICK, logId: "log_missing" }));
		expect(res.status).toBe(404);
		expect(forgotten).toHaveLength(0);
	});

	test("a bad source key is 400", async () => {
		const { app } = makeApp();
		const token = await pair(app);
		const res = await app.handle(post("/api/companion/confirm-match", token, { ...PICK, sourceKey: "kingdom" }));
		expect(res.status).toBe(400);
	});

	test("401 without a device token", async () => {
		const { app } = makeApp();
		const res = await app.handle(
			new Request("http://test/api/companion/confirm-match", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(PICK),
			}),
		);
		expect(res.status).toBe(401);
	});
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/server && bun test src/routes/companion-match.test.ts`
Expected: FAIL. TypeScript or runtime errors for the unknown options `resolver` / `searchTitles`, and 404s for the new paths.

- [ ] **Step 3: Change `routes/companion.ts`**

3a. Update the imports:

```ts
import { z } from "zod";
import {
	type CompanionMatchCandidate,
	type CompanionNowWatching,
	type CompanionNowWatchingView,
	type CompanionTitleResolving,
	companionMatchChoiceView,
	companionNowWatchingBody,
	companionPosterUrl,
} from "../lib/companion-now-watching";
import { createCompanionMatching, searchCompanionTitles } from "../lib/companion-now-watching-redis";
import { type CompanionCorrectInput, type CompanionCorrectResult, correctCompanionMatch } from "../lib/companion-match-correct";
import { type CompanionTitlePick, writeCompanionTitleOverride } from "../lib/companion-title-patron";
```

Remove the old `createCompanionNowWatching` import, and the alias from Task 6 if you added it.

3b. Add the body schemas and a body reader under `readBearerToken`:

```ts
const companionMatchPickBody = z.object({
	provider: z.enum(["netflix", "disney", "hotstar", "prime", "apple", "max", "web"]),
	sourceKey: z.string().min(4).max(400).regex(/^(id|name):/),
	media: z.enum(["movie", "tv"]),
	tmdbId: z.number().int().positive(),
});
const companionCorrectBody = companionMatchPickBody.extend({
	logId: z.string().trim().min(1).max(80),
});

/** `aot: false` may already have parsed the body; reading it twice throws. */
async function readJsonBody(body: unknown, request: Request): Promise<unknown | undefined> {
	if (body != null) return body;
	try {
		return await request.json();
	} catch {
		return undefined;
	}
}

function pickKind(media: "movie" | "tv"): "movie" | "episode" {
	return media === "movie" ? "movie" : "episode";
}
```

3c. Extend `CompanionRouteOptions`:

```ts
	resolver?: Pick<CompanionTitleResolving, "forget">;
	searchTitles?: (input: { kind: "movie" | "episode"; title: string }) => Promise<CompanionMatchCandidate[]>;
	writeOverride?: (userId: string, pick: CompanionTitlePick) => Promise<void>;
	correctMatch?: (userId: string, input: CompanionCorrectInput) => Promise<CompanionCorrectResult>;
```

and in `buildCompanionRoute`, next to the other defaults:

```ts
	const resolver = options.resolver;
	const searchTitles = options.searchTitles ?? searchCompanionTitles;
	const writeOverride = options.writeOverride ?? writeCompanionTitleOverride;
	const correctMatch = options.correctMatch ?? correctCompanionMatch;
```

3d. In the `/api/companion/now-watching` handler, replace the `watching.heartbeat(` call and its `const view =` with:

```ts
			const { view, resolution } = await watching.heartbeatWithMatch(
				session.userId,
				parsed.data,
				session.deviceId,
			);
```

and replace the final `return { watching: view, logged, titleUrl, autoLog };` with:

```ts
			const media = parsed.data.media;
			const match =
				resolution && media && !parsed.data.clear
					? {
							provider: media.provider,
							sourceKey: resolution.sourceKey,
							confident: resolution.confident,
							alternatives: resolution.alternatives.map(companionMatchChoiceView),
						}
					: null;
			return { watching: view, logged, titleUrl, autoLog, match };
```

3e. Chain three routes after `/api/companion/log-rating`. Put them before the closing `as unknown as Elysia`:

```ts
		.get("/api/companion/title-search", async (ctx) => {
			const { request, status } = ctx;
			const token = readBearerToken(request);
			if (!token) return status(401, "Sign in");
			const session = await pairing.session(token);
			if (!session) return status(401, "Sign in");
			const limited = rateLimitHit(`companion:search:${session.userId}`, { limit: 20, windowMs: 60_000 });
			if (!limited.ok) return status(429, "Slow down");
			const url = new URL(request.url);
			const kind = url.searchParams.get("kind");
			const query = (url.searchParams.get("q") ?? "").trim();
			if ((kind !== "movie" && kind !== "tv") || query.length < 1 || query.length > 120) {
				return status(400, "Invalid query");
			}
			const rows = await searchTitles({ kind: pickKind(kind), title: query });
			return {
				choices: rows.slice(0, 8).map((row) => ({
					tmdbId: row.id,
					media: kind,
					title: row.title,
					year: row.year ?? null,
					posterUrl: companionPosterUrl(row.posterPath),
				})),
			};
		})
		.post("/api/companion/confirm-match", async (ctx) => {
			const { request, status, body } = ctx;
			const token = readBearerToken(request);
			if (!token) return status(401, "Sign in");
			const session = await pairing.session(token);
			if (!session) return status(401, "Sign in");
			const limited = rateLimitHit(`companion:fix:${session.userId}`, { limit: 20, windowMs: 60_000 });
			if (!limited.ok) return status(429, "Slow down");
			const parsed = companionMatchPickBody.safeParse(await readJsonBody(body, request));
			if (!parsed.success) return status(400, "Invalid body");
			await writeOverride(session.userId, parsed.data);
			await resolver?.forget(session.userId, parsed.data.provider, pickKind(parsed.data.media), parsed.data.sourceKey);
			return { ok: true as const };
		})
		.post("/api/companion/correct-match", async (ctx) => {
			const { request, status, body } = ctx;
			const token = readBearerToken(request);
			if (!token) return status(401, "Sign in");
			const session = await pairing.session(token);
			if (!session) return status(401, "Sign in");
			const limited = rateLimitHit(`companion:fix:${session.userId}`, { limit: 20, windowMs: 60_000 });
			if (!limited.ok) return status(429, "Slow down");
			const parsed = companionCorrectBody.safeParse(await readJsonBody(body, request));
			if (!parsed.success) return status(400, "Invalid body");
			const result = await correctMatch(session.userId, parsed.data);
			switch (result.status) {
				case "ok":
					await resolver?.forget(session.userId, parsed.data.provider, pickKind(parsed.data.media), parsed.data.sourceKey);
					return { ok: true as const, title: result.title };
				case "not_found":
					return status(404, "Log not found");
				case "kind_mismatch":
					return status(400, "Wrong kind");
				case "cache_failed":
					return status(502, "Catalogue unavailable");
				default: {
					const _exhaustive: never = result;
					return _exhaustive;
				}
			}
		}) as unknown as Elysia;
```

Remove the old `as unknown as Elysia` from the end of `log-rating`, because the chain now ends here.

3f. Production wiring at the bottom:

```ts
const companionMatching = createCompanionMatching();

/** Production route — hashed codes and device tokens in Postgres. */
export const companionRoute = buildCompanionRoute({
	store: drizzleCompanionPairingStore,
	watching: companionMatching.watching,
	resolver: companionMatching.resolver,
	publicOrigin: companionButtonOrigin(env.BETTER_AUTH_URL),
	profileForUser: loadCompanionProfileForUser,
});
```

- [ ] **Step 4: Run all Companion server tests**

Run: `cd apps/server && bun test src/routes/companion src/lib/companion`
Expected: PASS for every file, including the existing `companion.test.ts` and `companion-now-watching.test.ts`.

- [ ] **Step 5: Typecheck the server**

Run: `cd apps/server && bunx tsc -p tsconfig.json --noEmit 2>&1 | grep -i companion`
Expected: no output. Errors elsewhere were there before; leave them.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/routes/companion.ts apps/server/src/routes/companion-match.test.ts
git commit -m "feat(companion): report match choices and let patrons confirm or correct" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Extension sends hints (Netflix)

**Files:**
- Modify: `apps/sense-companion/src/presence/activity-log.ts` (`SenseMedia` at line 26)
- Modify: `apps/sense-companion/src/presence/shim.ts` (`readSenseMedia` at ~line 84)
- Modify: `apps/sense-companion/src/presence/premid-globals.d.ts`
- Modify: `apps/sense-companion/vendor/premid-activities/types/premid/index.d.ts` (~line 505)
- Modify: `apps/sense-companion/vendor/premid-activities/websites/N/Netflix/presence.ts` (~lines 161 and 219)
- Test: `apps/sense-companion/src/presence/shim.test.ts`

- [ ] **Step 1: Write the failing tests** (append inside the `describe("Presence shim"` block)

```ts
	test("reportSenseMedia keeps valid hints and drops junk", async () => {
		const sent: unknown[] = [];
		configurePresenceRuntime({ service: "Netflix", settings: {}, emit: (m) => { sent.push(m); } });
		const presence = new Presence({ clientId: "test-client" });
		reportSenseMedia({
			provider: "netflix",
			kind: "episode",
			title: "Kingdom",
			season: 2,
			episode: 5,
			positionSec: 10,
			durationSec: 3000,
			hints: {
				serviceTitleId: "80180171",
				seasonCount: 2,
				seasonEpisodeCount: 6,
				year: 2019,
				originalTitle: "x".repeat(400),
			},
		} as never);
		await presence.setActivity({ details: "Kingdom" });
		const media = (sent[0] as { senseMedia: { hints?: Record<string, unknown> } }).senseMedia;
		expect(media.hints).toEqual({
			serviceTitleId: "80180171",
			seasonCount: 2,
			seasonEpisodeCount: 6,
			year: 2019,
			originalTitle: "x".repeat(300),
		});
	});

	test("hints with nothing usable are left off", async () => {
		const sent: unknown[] = [];
		configurePresenceRuntime({ service: "Netflix", settings: {}, emit: (m) => { sent.push(m); } });
		const presence = new Presence({ clientId: "test-client" });
		reportSenseMedia({
			provider: "netflix", kind: "movie", title: "Dune", season: null, episode: null,
			positionSec: 1, durationSec: 9000, hints: { year: Number.NaN, seasonCount: -1 },
		} as never);
		await presence.setActivity({ details: "Dune" });
		const media = (sent[0] as { senseMedia: Record<string, unknown> }).senseMedia;
		expect("hints" in media).toBe(false);
	});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/sense-companion && bun test src/presence/shim.test.ts`
Expected: FAIL, `media.hints` is `undefined`.

- [ ] **Step 3: Add the type and the sanitizer**

In `activity-log.ts`, add above `SenseMedia`:

```ts
/** Extra facts that tell same-name titles apart. All optional. */
export type SenseMediaHints = {
	/** The service's id for the show or film (never an episode id). */
	serviceTitleId?: string;
	year?: number;
	originalTitle?: string;
	seasonCount?: number;
	seasonEpisodeCount?: number;
};
```

and add `hints?: SenseMediaHints;` as the last field of `SenseMedia`.

In `shim.ts`, import `SenseMediaHints` alongside `SenseMedia`, add this function, and spread it into the object `readSenseMedia` returns (after `serviceLabel`): `...withSenseMediaHints(media.hints),`

```ts
function positiveInt(value: unknown, max: number): number | undefined {
	return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max
		? value
		: undefined;
}

/** Keep only well-formed hints. Returns `{}` when nothing is usable, so the key is left off. */
function withSenseMediaHints(value: unknown): { hints?: SenseMediaHints } {
	if (typeof value !== "object" || value === null) return {};
	const raw = value as Record<string, unknown>;
	const hints: SenseMediaHints = {};
	if (typeof raw.serviceTitleId === "string" && raw.serviceTitleId.trim()) {
		const id = raw.serviceTitleId.trim();
		if (id.length <= 64) hints.serviceTitleId = id;
	}
	const year = positiveInt(raw.year, 2100);
	if (year != null && year >= 1870) hints.year = year;
	if (typeof raw.originalTitle === "string" && raw.originalTitle.trim()) {
		hints.originalTitle = raw.originalTitle.trim().slice(0, 300);
	}
	const seasonCount = positiveInt(raw.seasonCount, 500);
	if (seasonCount != null) hints.seasonCount = seasonCount;
	const seasonEpisodeCount = positiveInt(raw.seasonEpisodeCount, 5000);
	if (seasonEpisodeCount != null) hints.seasonEpisodeCount = seasonEpisodeCount;
	return Object.keys(hints).length > 0 ? { hints } : {};
}
```

In both `premid-globals.d.ts` and the vendored `types/premid/index.d.ts`, add these to the `reportSenseMedia` media parameter:

```ts
		episodeTitle?: string;
		hints?: {
			serviceTitleId?: string;
			year?: number;
			originalTitle?: string;
			seasonCount?: number;
			seasonEpisodeCount?: number;
		};
```

(In the vendored file, use its 4-space style. Skip `episodeTitle` where it's already there.)

- [ ] **Step 4: Send hints from Netflix**

In `vendor/premid-activities/websites/N/Netflix/presence.ts`, in the show branch's `reportSenseMedia({ … })`, add after `durationSec`:

```ts
        hints: {
          serviceTitleId: String(metadata.data.video.id),
          seasonCount: videoData.seasons.length,
          ...(season ? { seasonEpisodeCount: season.episodes.length } : {}),
          // Netflix season years can be the Netflix release, so the server only scores this, never filters on it.
          ...(videoData.seasons.length > 0
            ? { year: Math.min(...videoData.seasons.map(s => s.year).filter(y => Number.isFinite(y))) }
            : {}),
        },
```

In the movie branch's `reportSenseMedia({ … })`, add after `durationSec`:

```ts
        hints: {
          serviceTitleId: String(metadata.data.video.id),
          year: (metadata.data.video as MovieVideo).year,
        },
```

If `MovieVideo` isn't already imported at the top of the file, add it to the existing `import type { … } from './types.js'` line. If `Math.min` of an empty filtered list gives `Infinity`, the shim's `positiveInt(…, 2100)` drops it, so no extra guard is needed.

- [ ] **Step 5: Run the tests**

Run: `cd apps/sense-companion && bun test src/presence/shim.test.ts`
Expected: PASS, including both new tests.

- [ ] **Step 6: Commit**

```bash
git add apps/sense-companion/src/presence/activity-log.ts apps/sense-companion/src/presence/shim.ts apps/sense-companion/src/presence/shim.test.ts apps/sense-companion/src/presence/premid-globals.d.ts apps/sense-companion/vendor/premid-activities/types/premid/index.d.ts "apps/sense-companion/vendor/premid-activities/websites/N/Netflix/presence.ts"
git commit -m "feat(companion): send Netflix title hints with each heartbeat" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

**Other services:** open `vendor/premid-activities/websites/{D/Disney+,P/Prime Video,A/Apple TV+,H/HBO Max}/presence.ts` and look at each `reportSenseMedia` call. Add `hints` only where the script already holds a **show or film** id, a year or a season count in a variable. Never parse an episode id out of the URL. Write down per service what you found in the task report. Leaving a service without hints is fine: it falls back to name-only scoring.

---

### Task 10: Extension reads the match report and calls the fix routes

**Files:**
- Create: `apps/sense-companion/src/pairing/match-report.ts`, `match-report.test.ts`
- Create: `apps/sense-companion/src/pairing/match-fix.ts`, `match-fix.test.ts`
- Modify: `apps/sense-companion/src/pairing/now-watching.ts`
- Modify: `apps/sense-companion/src/presence/logged-notice.ts`
- Modify: `apps/sense-companion/src/presence/autolog-error-notice.ts`, `autolog-error-handler.ts`
- Modify: `apps/sense-companion/entrypoints/background.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/sense-companion/src/pairing/match-report.test.ts
import { describe, expect, test } from "bun:test";
import { readCompanionMatchFix } from "./match-report.ts";

describe("readCompanionMatchFix", () => {
	test("reads provider, source key and choices", () => {
		expect(
			readCompanionMatchFix({
				provider: "netflix",
				sourceKey: "id:80180171",
				confident: false,
				alternatives: [
					{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: "https://image.tmdb.org/t/p/w342/a.jpg" },
					{ tmdbId: "bad", media: "tv", title: "x" },
				],
			}),
		).toEqual({
			provider: "netflix",
			sourceKey: "id:80180171",
			confident: false,
			alternatives: [
				{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: "https://image.tmdb.org/t/p/w342/a.jpg" },
			],
		});
	});

	test("drops a poster that is not from TMDb", () => {
		const fix = readCompanionMatchFix({
			provider: "netflix", sourceKey: "name:x", confident: true,
			alternatives: [{ tmdbId: 1, media: "movie", title: "X", year: null, posterUrl: "https://evil.example/a.jpg" }],
		});
		expect(fix?.alternatives[0]?.posterUrl).toBeNull();
	});

	test("null for a missing source key", () => {
		expect(readCompanionMatchFix({ provider: "netflix", alternatives: [] })).toBeNull();
	});
});
```

```ts
// apps/sense-companion/src/pairing/match-fix.test.ts
import { describe, expect, test } from "bun:test";
import { isCompanionMatchFixRequest, runCompanionMatchFix } from "./match-fix.ts";

const store = { get: async () => "tok", set: async () => {}, clear: async () => {} };
const PICK = { provider: "netflix", sourceKey: "name:kingdom", media: "tv" as const, tmdbId: 1001 };

describe("isCompanionMatchFixRequest", () => {
	test("accepts the three ops", () => {
		expect(isCompanionMatchFixRequest({ type: "sense-companion:match-fix", id: "1", op: "search", media: "tv", query: "Kingdom" })).toBe(true);
		expect(isCompanionMatchFixRequest({ type: "sense-companion:match-fix", id: "1", op: "confirm", pick: PICK })).toBe(true);
		expect(isCompanionMatchFixRequest({ type: "sense-companion:match-fix", id: "1", op: "correct", logId: "log_1", pick: PICK })).toBe(true);
		expect(isCompanionMatchFixRequest({ type: "sense-companion:match-fix", id: "1", op: "delete" })).toBe(false);
	});
});

describe("runCompanionMatchFix", () => {
	test("search calls title-search and reads the choices", async () => {
		const urls: string[] = [];
		const result = await runCompanionMatchFix({
			store,
			origin: "https://sense.example",
			request: { type: "sense-companion:match-fix", id: "1", op: "search", media: "tv", query: "King dom" },
			fetchImpl: async (url) => {
				urls.push(url);
				return new Response(JSON.stringify({ choices: [{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: null }] }));
			},
		});
		expect(urls[0]).toBe("https://sense.example/api/companion/title-search?kind=tv&q=King+dom");
		expect(result).toEqual({ ok: true, choices: [{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: null }] });
	});

	test("correct posts the log id and pick and returns the title", async () => {
		let sent: unknown = null;
		const result = await runCompanionMatchFix({
			store,
			origin: "https://sense.example",
			request: { type: "sense-companion:match-fix", id: "1", op: "correct", logId: "log_1", pick: PICK },
			fetchImpl: async (_url, init) => {
				sent = JSON.parse(init?.body ?? "null");
				return new Response(JSON.stringify({ ok: true, title: "Kingdom" }));
			},
		});
		expect(sent).toEqual({ ...PICK, logId: "log_1" });
		expect(result).toEqual({ ok: true, title: "Kingdom" });
	});

	test("a failed response is not ok", async () => {
		const result = await runCompanionMatchFix({
			store,
			origin: "https://sense.example",
			request: { type: "sense-companion:match-fix", id: "1", op: "confirm", pick: PICK },
			fetchImpl: async () => new Response("no", { status: 404 }),
		});
		expect(result).toEqual({ ok: false });
	});
});
```

Before writing `store`, check `src/pairing/client.ts` for the exact `CompanionTokenStore` shape and match it.

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `cd apps/sense-companion && bun test src/pairing/match-report.test.ts src/pairing/match-fix.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Write `match-report.ts`**

```ts
// apps/sense-companion/src/pairing/match-report.ts
/** One title the patron can pick when the Companion matched wrongly or couldn't decide. */
export type CompanionMatchChoice = {
	tmdbId: number;
	media: "movie" | "tv";
	title: string;
	year: number | null;
	/** TMDb poster only. Anything else is dropped. */
	posterUrl: string | null;
};

/** The heartbeat's `match` field: enough to confirm or correct this title. */
export type CompanionMatchFix = {
	provider: string;
	sourceKey: string;
	confident: boolean;
	alternatives: CompanionMatchChoice[];
};

export type CompanionMatchPick = {
	provider: string;
	sourceKey: string;
	media: "movie" | "tv";
	tmdbId: number;
};

const TMDB_POSTER_PREFIX = "https://image.tmdb.org/";

export function readCompanionMatchChoice(value: unknown): CompanionMatchChoice | null {
	if (typeof value !== "object" || value === null) return null;
	const row = value as Record<string, unknown>;
	if (typeof row.tmdbId !== "number" || !Number.isInteger(row.tmdbId) || row.tmdbId <= 0) return null;
	if (row.media !== "movie" && row.media !== "tv") return null;
	if (typeof row.title !== "string" || row.title.length === 0) return null;
	return {
		tmdbId: row.tmdbId,
		media: row.media,
		title: row.title.slice(0, 300),
		year: typeof row.year === "number" && Number.isInteger(row.year) ? row.year : null,
		posterUrl:
			typeof row.posterUrl === "string" && row.posterUrl.startsWith(TMDB_POSTER_PREFIX)
				? row.posterUrl
				: null,
	};
}

export function readCompanionMatchChoices(value: unknown): CompanionMatchChoice[] {
	if (!Array.isArray(value)) return [];
	return value
		.map(readCompanionMatchChoice)
		.filter((c): c is CompanionMatchChoice => c != null)
		.slice(0, 8);
}

export function readCompanionMatchFix(value: unknown): CompanionMatchFix | null {
	if (typeof value !== "object" || value === null) return null;
	const row = value as Record<string, unknown>;
	if (typeof row.provider !== "string" || row.provider.length === 0) return null;
	if (typeof row.sourceKey !== "string" || !/^(id|name):/.test(row.sourceKey)) return null;
	return {
		provider: row.provider,
		sourceKey: row.sourceKey,
		confident: row.confident === true,
		alternatives: readCompanionMatchChoices(row.alternatives),
	};
}

export function companionMatchPick(fix: CompanionMatchFix, choice: CompanionMatchChoice): CompanionMatchPick {
	return { provider: fix.provider, sourceKey: fix.sourceKey, media: choice.media, tmdbId: choice.tmdbId };
}
```

- [ ] **Step 4: Write `match-fix.ts`**

```ts
// apps/sense-companion/src/pairing/match-fix.ts
import type { CompanionTokenStore } from "./client.ts";
import {
	type CompanionMatchChoice,
	type CompanionMatchPick,
	readCompanionMatchChoices,
} from "./match-report.ts";
import { SENSE_COMPANION_API_ORIGIN } from "./origin.ts";

export type CompanionMatchFixRequest =
	| { type: "sense-companion:match-fix"; id: string; op: "search"; media: "movie" | "tv"; query: string }
	| { type: "sense-companion:match-fix"; id: string; op: "confirm"; pick: CompanionMatchPick }
	| { type: "sense-companion:match-fix"; id: string; op: "correct"; logId: string; pick: CompanionMatchPick };

export type CompanionMatchFixResult =
	| { ok: true; choices?: CompanionMatchChoice[]; title?: string }
	| { ok: false };

type FetchLike = (
	input: string,
	init?: { method?: string; headers?: Record<string, string>; body?: string; targetAddressSpace?: "loopback" },
) => Promise<Response>;

function isPick(value: unknown): value is CompanionMatchPick {
	if (typeof value !== "object" || value === null) return false;
	const pick = value as Record<string, unknown>;
	return (
		typeof pick.provider === "string" &&
		typeof pick.sourceKey === "string" &&
		(pick.media === "movie" || pick.media === "tv") &&
		typeof pick.tmdbId === "number"
	);
}

export function isCompanionMatchFixRequest(value: unknown): value is CompanionMatchFixRequest {
	if (typeof value !== "object" || value === null) return false;
	const message = value as Record<string, unknown>;
	if (message.type !== "sense-companion:match-fix" || typeof message.id !== "string") return false;
	switch (message.op) {
		case "search":
			return (message.media === "movie" || message.media === "tv") && typeof message.query === "string";
		case "confirm":
			return isPick(message.pick);
		case "correct":
			return typeof message.logId === "string" && message.logId.length > 0 && isPick(message.pick);
		default:
			return false;
	}
}

function isLoopbackOrigin(origin: string): boolean {
	return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
}

/** Search, confirm, or correct a title with the paired token. Runs in the background worker. */
export async function runCompanionMatchFix(input: {
	store: CompanionTokenStore;
	request: CompanionMatchFixRequest;
	origin?: string;
	fetchImpl?: FetchLike;
}): Promise<CompanionMatchFixResult> {
	const token = await input.store.get();
	if (!token) return { ok: false };
	const origin = input.origin ?? SENSE_COMPANION_API_ORIGIN;
	const fetchImpl = input.fetchImpl ?? fetch;
	const local = isLoopbackOrigin(origin) ? { targetAddressSpace: "loopback" as const } : {};
	const auth = { authorization: `Bearer ${token}` };
	const request = input.request;
	try {
		if (request.op === "search") {
			const params = new URLSearchParams({ kind: request.media, q: request.query.trim() });
			const res = await fetchImpl(`${origin}/api/companion/title-search?${params}`, { headers: auth, ...local });
			if (!res.ok) return { ok: false };
			const body = (await res.json()) as { choices?: unknown };
			return { ok: true, choices: readCompanionMatchChoices(body.choices) };
		}
		const path = request.op === "confirm" ? "confirm-match" : "correct-match";
		const payload = request.op === "confirm" ? request.pick : { ...request.pick, logId: request.logId };
		const res = await fetchImpl(`${origin}/api/companion/${path}`, {
			method: "POST",
			headers: { ...auth, "content-type": "application/json" },
			body: JSON.stringify(payload),
			...local,
		});
		if (!res.ok) return { ok: false };
		const body = (await res.json().catch(() => ({}))) as { title?: unknown };
		return typeof body.title === "string" ? { ok: true, title: body.title } : { ok: true };
	} catch (error) {
		console.error("Sense Companion match fix failed", request.op, error);
		return { ok: false };
	}
}
```

- [ ] **Step 5: Carry `match` through the heartbeat and the notices**

5a. `now-watching.ts`: import `readCompanionMatchFix` and `CompanionMatchFix` from `./match-report.ts`. Add `match: CompanionMatchFix | null;` to the return type. Add `match: null` to every early `return { … }`. In the success path, after `autoLog = …`:

```ts
				match = readCompanionMatchFix((payload as { match?: unknown }).match);
```

Declare `let match: CompanionMatchFix | null = null;` next to `let autoLog`, and return `{ status: "sent", logged, titleUrl, autoLog, match }`.

5b. `logged-notice.ts`: import `type CompanionMatchFix, readCompanionMatchFix` from `../pairing/match-report.ts`. Add `fix?: CompanionMatchFix;` to `CompanionLoggedNotice`, add `fix?: unknown;` to the cast in the reader, and append to the returned object:

```ts
		...(readCompanionMatchFix(notice.fix) ? { fix: readCompanionMatchFix(notice.fix) as CompanionMatchFix } : {}),
```

5c. `autolog-error-notice.ts`: import the same. Add `fix?: CompanionMatchFix;` to `CompanionAutologErrorNotice`, add `fix?: unknown` to the reader cast, and in `readCompanionAutologErrorNotice`'s return add:

```ts
		...(readCompanionMatchFix(row.fix) ? { fix: readCompanionMatchFix(row.fix) as CompanionMatchFix } : {}),
```

Then in `autologErrorToastCopy`, at the top of `case "unmatched": {`, add:

```ts
			if (report.reason === "no_match" && (notice.fix?.alternatives.length ?? 0) > 0) {
				return {
					headline: `Which ${title} is this?`,
					body: "More than one title has this name. Pick the one you’re watching and Sense will log it when you finish.",
					actionLabel: "Pick the title",
					ariaLabel: `Sense isn’t sure which ${title} this is. Pick the title to log it.`,
					variant: "error",
				};
			}
```

5d. `autolog-error-handler.ts`: in `buildCompanionAutologErrorNotice`, add `fix?: CompanionMatchFix | null` to the input type and `...(input.fix ? { fix: input.fix } : {}),` to the returned object (import the type).

5e. `background.ts`:
- Import `isCompanionMatchFixRequest, runCompanionMatchFix` from `../src/pairing/match-fix`, and `type CompanionMatchFix` from `../src/pairing/match-report`.
- Next to `let cachedAutoLog…` (line ~105), add `let cachedMatch: CompanionMatchFix | null = null;`.
- In `saveNowWatching`: add `match: null` to the `!token` return. In the throttled return, add `match: nextKey === cachedAutoLogKey ? cachedMatch : null,`. Where `cachedAutoLog = null;` is set, also set `cachedMatch = null;`. Where `cachedAutoLog = saved.autoLog;` is set, also set `cachedMatch = saved.match;`.
- Replace `if (saved.logged) forwardLoggedNotice(saved.logged, replyPort);` with:

```ts
				if (saved.logged) {
					forwardLoggedNotice(
						saved.match ? { ...saved.logged, fix: saved.match } : saved.logged,
						replyPort,
					);
				}
```

- In the `buildCompanionAutologErrorNotice({ … })` call, add `fix: saved.match,`.
- In `port.onMessage`, before the `isCompanionRateRequest` check, add:

```ts
			if (isCompanionMatchFixRequest(message)) {
				const request = message;
				void runCompanionMatchFix({ store: chromeCompanionTokenStore, request }).then((result) => {
					try {
						port.postMessage({ type: "sense-companion:match-fix-result", id: request.id, ...result });
					} catch {
						// The streaming tab closed first.
					}
				});
				return;
			}
```

- [ ] **Step 6: Add a copy test** (append to `src/presence/autolog-error-notice.test.ts`)

```ts
test("an ambiguous match asks the patron to pick", () => {
	const copy = autologErrorToastCopy({
		type: "sense-companion:autolog-error",
		title: "Kingdom",
		titleUrl: null,
		senseHomeUrl: "https://sense.example/home",
		report: { status: "unmatched", reason: "no_match", timing: "early" },
		fix: {
			provider: "netflix",
			sourceKey: "name:kingdom",
			confident: false,
			alternatives: [{ tmdbId: 1001, media: "tv", title: "Kingdom", year: 2019, posterUrl: null }],
		},
	});
	expect(copy?.headline).toBe("Which Kingdom is this?");
	expect(copy?.actionLabel).toBe("Pick the title");
});
```

(Import `autologErrorToastCopy` at the top if the file doesn't already.)

- [ ] **Step 7: Run the extension tests**

Run: `cd apps/sense-companion && bun test`
Expected: PASS for every file.

- [ ] **Step 8: Commit**

```bash
git add apps/sense-companion/src/pairing/match-report.ts apps/sense-companion/src/pairing/match-report.test.ts apps/sense-companion/src/pairing/match-fix.ts apps/sense-companion/src/pairing/match-fix.test.ts apps/sense-companion/src/pairing/now-watching.ts apps/sense-companion/src/presence/logged-notice.ts apps/sense-companion/src/presence/autolog-error-notice.ts apps/sense-companion/src/presence/autolog-error-notice.test.ts apps/sense-companion/src/presence/autolog-error-handler.ts apps/sense-companion/entrypoints/background.ts
git commit -m "feat(companion): carry match choices to the toasts and relay fixes" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Title picker in the toasts

**Files:**
- Create: `apps/sense-companion/src/presence/title-picker-view.ts`
- Test: `apps/sense-companion/src/presence/title-picker.test.ts` (pure helpers; the bun tests have no DOM)
- Modify: `apps/sense-companion/src/presence/logged-toast-view.ts`
- Modify: `apps/sense-companion/src/presence/autolog-error-toast-view.ts`, `autolog-error-handler.ts`
- Modify: `apps/sense-companion/entrypoints/streaming.content.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/sense-companion/src/presence/title-picker.test.ts
import { describe, expect, test } from "bun:test";
import { mergePickerChoices, titlePickerChoiceLabel } from "./title-picker-view.ts";

const A = { tmdbId: 1, media: "tv" as const, title: "Kingdom", year: 2019, posterUrl: null };
const B = { tmdbId: 2, media: "tv" as const, title: "Kingdom", year: 2012, posterUrl: null };

describe("title picker helpers", () => {
	test("label shows the year when known", () => {
		expect(titlePickerChoiceLabel(A)).toBe("Kingdom (2019)");
		expect(titlePickerChoiceLabel({ ...A, year: null })).toBe("Kingdom");
	});
	test("search results go after the alternatives without duplicates", () => {
		expect(mergePickerChoices([A], [B, A]).map((c) => c.tmdbId)).toEqual([1, 2]);
	});
	test("the current wrong title is left out", () => {
		expect(mergePickerChoices([A, B], [], 2).map((c) => c.tmdbId)).toEqual([1]);
	});
});
```

- [ ] **Step 2: Run the test to make sure it fails**

Run: `cd apps/sense-companion && bun test src/presence/title-picker.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the picker**

```ts
// apps/sense-companion/src/presence/title-picker-view.ts
import type { CompanionMatchChoice } from "../pairing/match-report.ts";

export function titlePickerChoiceLabel(choice: CompanionMatchChoice): string {
	return choice.year != null ? `${choice.title} (${choice.year})` : choice.title;
}

/** Alternatives first, then search results. One row per TMDb id; `excludeId` is the current wrong title. */
export function mergePickerChoices(
	alternatives: readonly CompanionMatchChoice[],
	results: readonly CompanionMatchChoice[],
	excludeId?: number,
): CompanionMatchChoice[] {
	const seen = new Set<number>();
	const out: CompanionMatchChoice[] = [];
	for (const choice of [...alternatives, ...results]) {
		if (choice.tmdbId === excludeId || seen.has(choice.tmdbId)) continue;
		seen.add(choice.tmdbId);
		out.push(choice);
	}
	return out.slice(0, 8);
}

/** Styles shared by both toasts. Uses the same palette as the logged toast. */
export const TITLE_PICKER_STYLE = `
.picker { margin-top: 10px; display: flex; flex-direction: column; gap: 8px; }
.picker-list { display: flex; flex-direction: column; gap: 4px; max-height: 13rem; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
.picker-row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px; border-radius: 12px; background: transparent; text-align: left; color: #f4f1ea; font-weight: 500; }
.picker-row:hover, .picker-row:focus-visible { background: #1c1c1c; outline: none; }
.picker-row img, .picker-row .picker-thumb { flex: none; width: 28px; height: 42px; border-radius: 6px; object-fit: cover; background: #1c1c1c; }
.picker-search { width: 100%; box-sizing: border-box; padding: 9px 12px; border: 0; border-radius: 999px; background: #1c1c1c; color: #f4f1ea; font: inherit; font-size: 13px; outline: none; }
.picker-status { margin: 0; color: #a39b90; font-size: 12px; font-weight: 500; min-height: 1em; }
`;

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MIN_CHARS = 2;

export function mountTitlePicker(opts: {
	alternatives: readonly CompanionMatchChoice[];
	excludeId?: number;
	onSearch: (query: string) => Promise<CompanionMatchChoice[] | null>;
	onPick: (choice: CompanionMatchChoice) => Promise<boolean>;
	onCancel: () => void;
}): HTMLElement {
	const root = document.createElement("div");
	root.className = "picker";
	const list = document.createElement("div");
	list.className = "picker-list";
	list.setAttribute("role", "listbox");
	list.setAttribute("aria-label", "Pick the title you’re watching");
	const search = document.createElement("input");
	search.className = "picker-search";
	search.type = "search";
	search.placeholder = "Search for the title";
	search.setAttribute("aria-label", "Search for the title");
	const status = document.createElement("p");
	status.className = "picker-status";
	status.setAttribute("aria-live", "polite");
	const actions = document.createElement("div");
	actions.className = "actions";
	const cancel = document.createElement("button");
	cancel.type = "button";
	cancel.className = "quiet";
	cancel.textContent = "Cancel";
	actions.append(cancel);

	let busy = false;
	const render = (choices: readonly CompanionMatchChoice[]) => {
		list.replaceChildren();
		for (const choice of choices) {
			const row = document.createElement("button");
			row.type = "button";
			row.className = "picker-row";
			row.setAttribute("role", "option");
			if (choice.posterUrl) {
				const img = document.createElement("img");
				img.src = choice.posterUrl;
				img.alt = "";
				img.loading = "lazy";
				row.append(img);
			} else {
				const blank = document.createElement("span");
				blank.className = "picker-thumb";
				row.append(blank);
			}
			const label = document.createElement("span");
			label.textContent = titlePickerChoiceLabel(choice);
			row.append(label);
			row.addEventListener("click", () => {
				if (busy) return;
				busy = true;
				status.textContent = "Saving…";
				void opts.onPick(choice).then((ok) => {
					busy = false;
					if (!ok) status.textContent = "Couldn’t save that. Try again.";
				});
			});
			list.append(row);
		}
		if (choices.length === 0) status.textContent = "No titles yet. Try a search.";
	};

	let timer: number | null = null;
	search.addEventListener("input", () => {
		if (timer != null) window.clearTimeout(timer);
		const query = search.value.trim();
		if (query.length < SEARCH_MIN_CHARS) {
			render(mergePickerChoices(opts.alternatives, [], opts.excludeId));
			status.textContent = "";
			return;
		}
		timer = window.setTimeout(() => {
			status.textContent = "Searching…";
			void opts.onSearch(query).then((results) => {
				if (search.value.trim() !== query) return;
				if (results == null) {
					status.textContent = "Search isn’t available right now.";
					return;
				}
				status.textContent = "";
				render(mergePickerChoices(opts.alternatives, results, opts.excludeId));
			});
		}, SEARCH_DEBOUNCE_MS);
	});
	// Keep typing inside the picker. The page's own shortcuts must not fire.
	search.addEventListener("keydown", (event) => event.stopPropagation());
	cancel.addEventListener("click", opts.onCancel);

	render(mergePickerChoices(opts.alternatives, [], opts.excludeId));
	root.append(list, search, status, actions);
	return root;
}
```

- [ ] **Step 4: Add "Wrong title?" to the logged toast**

In `logged-toast-view.ts`:
- Import `mountTitlePicker, TITLE_PICKER_STYLE` from `./title-picker-view.ts` and the types `CompanionMatchChoice, CompanionMatchFix` from `../pairing/match-report.ts`.
- Change `style.textContent = TOAST_STYLE;` to `style.textContent = TOAST_STYLE + TITLE_PICKER_STYLE;`.
- Change the signature to:

```ts
export type LoggedToastFixHandlers = {
	onSearch: (media: "movie" | "tv", query: string) => Promise<CompanionMatchChoice[] | null>;
	onCorrect: (fix: CompanionMatchFix, choice: CompanionMatchChoice) => Promise<string | null>;
};

export function showLoggedToast(
	notice: CompanionLoggedNotice,
	onRate: (rating: number) => Promise<boolean>,
	fixHandlers?: LoggedToastFixHandlers,
): void {
```

- After `actions.append(dismiss, save);`, add:

```ts
	const fix = notice.fix;
	if (fix && fixHandlers) {
		const wrong = document.createElement("button");
		wrong.type = "button";
		wrong.className = "quiet";
		wrong.textContent = "Wrong title?";
		// Left side of the row, before Not now.
		actions.prepend(wrong);
		wrong.addEventListener("click", () => {
			const restore = () => {
				picker.remove();
				card.append(ask, slider.root, actions);
			};
			const picker = mountTitlePicker({
				alternatives: fix.alternatives,
				onSearch: (query) => fixHandlers.onSearch(notice.kind, query),
				onCancel: restore,
				onPick: async (choice) => {
					const title = await fixHandlers.onCorrect(fix, choice);
					if (title == null) return false;
					label.textContent = `Moved to ${title}`;
					card.setAttribute("aria-label", `Moved to ${title}. How was it?`);
					wrong.remove();
					restore();
					return true;
				},
			});
			ask.remove();
			slider.root.remove();
			actions.remove();
			card.append(picker);
		});
	}
```

The picker only offers titles of the same kind as the log, because `notice.kind` drives the search and the server rejects a kind mismatch. That's intended: moving a film log onto a show isn't supported.

- The outside-click closer must not fire while the patron types in the picker. `onOutside` already ignores events whose `composedPath()` includes `host`, so no change is needed. Confirm this by hand in Task 12.

- [ ] **Step 5: Add "Pick the title" to the error toast**

In `autolog-error-handler.ts`, add a settable handler and pass it through:

```ts
import type { CompanionMatchChoice, CompanionMatchFix } from "../pairing/match-report.ts";

export type AutologMatchFixHandlers = {
	onSearch: (media: "movie" | "tv", query: string) => Promise<CompanionMatchChoice[] | null>;
	onConfirm: (fix: CompanionMatchFix, choice: CompanionMatchChoice) => Promise<boolean>;
};

let matchFixHandlers: AutologMatchFixHandlers | null = null;

/** The streaming tab registers this. Generic-video pages don't, so they keep the link only. */
export function setAutologMatchFixHandlers(handlers: AutologMatchFixHandlers | null): void {
	matchFixHandlers = handlers;
}
```

and change `showAutologErrorToast(notice);` to `showAutologErrorToast(notice, matchFixHandlers);`.

In `autolog-error-toast-view.ts`:
- Import `mountTitlePicker, TITLE_PICKER_STYLE` and the `AutologMatchFixHandlers` type, and append `TITLE_PICKER_STYLE` to the style text. The picker CSS uses `.actions`, `.quiet` and `button` from the logged toast. Check that this toast's CSS defines matching rules. If it doesn't, add these to the end of its style string:

```ts
const PICKER_BUTTON_STYLE = `
.picker button { margin: 0; padding: 8px 14px; border: 0; border-radius: 999px; background: #1c1c1c; color: #f4f1ea; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.picker button.quiet { background: transparent; color: #a39b90; font-weight: 500; }
.picker .actions { display: flex; justify-content: flex-end; gap: 8px; }
.picker .picker-row { padding: 6px; border-radius: 12px; background: transparent; font-weight: 500; }
`;
```

- Change the signature to `export function showAutologErrorToast(notice: CompanionAutologErrorNotice, fixHandlers?: AutologMatchFixHandlers | null): void`.
- Replace the block that builds the `open` link and appends the actions with:

```ts
	const href = autologErrorActionHref(notice);
	const fix = notice.fix;
	const media: "movie" | "tv" = notice.report.reason === "no_match" && fix?.alternatives[0]
		? fix.alternatives[0].media
		: "tv";
	if (fix && fixHandlers && copy.actionLabel === "Pick the title") {
		const pick = document.createElement("button");
		pick.type = "button";
		pick.className = "btn btn-primary";
		pick.textContent = copy.actionLabel;
		pick.addEventListener("click", () => {
			// Picking takes a while. Keep the toast up.
			hovered = true;
			clearAfterHover();
			const picker = mountTitlePicker({
				alternatives: fix.alternatives,
				onSearch: (query) => fixHandlers.onSearch(media, query),
				onCancel: () => {
					hovered = false;
					forceLeave();
				},
				onPick: async (choice) => {
					const ok = await fixHandlers.onConfirm(fix, choice);
					if (!ok) return false;
					headline.textContent = `Got it: ${choice.title}`;
					body.textContent = "Sense will log it when you finish.";
					picker.remove();
					actions.replaceChildren(dismiss);
					body.after(actions);
					hovered = false;
					window.setTimeout(forceLeave, 1_600);
					return true;
				},
			});
			actions.remove();
			body.after(picker);
		});
		actions.append(pick, dismiss);
	} else if (copy.actionLabel !== "Dismiss") {
		const open = document.createElement("a");
		open.className = "btn btn-primary";
		open.textContent = copy.actionLabel;
		open.href = href;
		open.target = "_blank";
		open.rel = "noopener noreferrer";
		actions.append(open, dismiss);
	} else {
		actions.append(dismiss);
	}
```

`hovered`, `clearAfterHover` and `forceLeave` are declared later in the function as `let`/`const`. Move their declarations (the `let hovered…` through `const forceLeave…` block) **above** this action block so the closures don't hit the temporal dead zone at click time. The click comes later, but Biome flags use-before-define, so move them anyway.

- [ ] **Step 6: Wire the streaming tab**

In `entrypoints/streaming.content.ts`:
- Import `type CompanionMatchChoice, type CompanionMatchFix, companionMatchPick` from `../src/pairing/match-report.ts`, and `setAutologMatchFixHandlers` from `../src/presence/autolog-error-handler.ts` (add it to the existing import).
- Add next to `requestLogRating`:

```ts
type MatchFixReply = { type: "sense-companion:match-fix-result"; id: string; ok: boolean; choices?: unknown; title?: unknown };

function isMatchFixReply(value: unknown, id: string): value is MatchFixReply {
	if (typeof value !== "object" || value === null) return false;
	const reply = value as { type?: unknown; id?: unknown; ok?: unknown };
	return reply.type === "sense-companion:match-fix-result" && reply.id === id && typeof reply.ok === "boolean";
}

/** Ask the background (it holds the token) to search, confirm, or correct. */
function requestMatchFix(message: Record<string, unknown>): Promise<MatchFixReply | null> {
	const id = crypto.randomUUID();
	try {
		const active = ensureWatchPort();
		const result = new Promise<MatchFixReply | null>((resolve) => {
			const timer = window.setTimeout(() => {
				active.onMessage.removeListener(onMessage);
				resolve(null);
			}, 10_000);
			const onMessage = (value: unknown) => {
				if (!isMatchFixReply(value, id)) return;
				window.clearTimeout(timer);
				active.onMessage.removeListener(onMessage);
				resolve(value);
			};
			active.onMessage.addListener(onMessage);
		});
		active.postMessage({ type: "sense-companion:match-fix", id, ...message });
		return result;
	} catch {
		watchPort = null;
		return Promise.resolve(null);
	}
}

async function searchTitles(media: "movie" | "tv", query: string): Promise<CompanionMatchChoice[] | null> {
	const reply = await requestMatchFix({ op: "search", media, query });
	if (!reply?.ok) return null;
	return readCompanionMatchChoices(reply.choices);
}

async function correctTitle(logId: string, fix: CompanionMatchFix, choice: CompanionMatchChoice): Promise<string | null> {
	const reply = await requestMatchFix({ op: "correct", logId, pick: companionMatchPick(fix, choice) });
	if (!reply?.ok) return null;
	return typeof reply.title === "string" ? reply.title : choice.title;
}

async function confirmTitle(fix: CompanionMatchFix, choice: CompanionMatchChoice): Promise<boolean> {
	const reply = await requestMatchFix({ op: "confirm", pick: companionMatchPick(fix, choice) });
	return reply?.ok === true;
}
```

(Also import `readCompanionMatchChoices`.)
- Change the `showLoggedToast(...)` call to:

```ts
	showLoggedToast(notice, (rating) => requestLogRating(notice.logId, rating), {
		onSearch: searchTitles,
		onCorrect: (fix, choice) => correctTitle(notice.logId, fix, choice),
	});
```

- Once, at the top level where the content script sets itself up (next to the first `ensureWatchPort` use, or in its `main()`), call:

```ts
setAutologMatchFixHandlers({ onSearch: searchTitles, onConfirm: confirmTitle });
```

- [ ] **Step 7: Run tests and build the extension**

Run: `cd apps/sense-companion && bun test && bun run build`
Expected: all tests PASS, and `wxt build` finishes with no type or bundle errors.

- [ ] **Step 8: Commit**

```bash
git add apps/sense-companion/src/presence/title-picker-view.ts apps/sense-companion/src/presence/title-picker.test.ts apps/sense-companion/src/presence/logged-toast-view.ts apps/sense-companion/src/presence/autolog-error-toast-view.ts apps/sense-companion/src/presence/autolog-error-handler.ts apps/sense-companion/entrypoints/streaming.content.ts
git commit -m "feat(companion): pick the right title from the logged and error toasts" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Verify end to end

**Files:** none (verification only, plus a lint fix if Biome finds issues)

- [ ] **Step 1: Full test suites**

Run: `cd apps/server && bun test src/lib/companion src/routes/companion` and `cd apps/sense-companion && bun test`
Expected: PASS.

- [ ] **Step 2: Types and lint on the touched files**

Run: `cd apps/server && bunx tsc -p tsconfig.json --noEmit 2>&1 | grep -i companion` (expect no output). Then from the repo root run `bunx biome check apps/server/src/lib/companion-* apps/server/src/routes/companion* apps/sense-companion/src apps/sense-companion/entrypoints packages/db/src/schema/companion.ts`.
Expected: no errors. If formatting differs, run the same command with `--write` and commit the result as `chore(companion): format`.

- [ ] **Step 3: Manual check on a real Netflix episode** (needs the user's machine: `bun dev`, extension loaded unpacked from `apps/sense-companion/.output/chrome-mv3`, paired, region set in Settings)

1. Play live-action *Kingdom* S2 on Netflix. In the API logs (`[companion] now-watching Kingdom`), and in Redis or devMemory, the `sense:companion:match:v2:netflix:episode:id:…` key exists. The profile Now Watching row links to the live-action show's `/tv/{id}`.
2. Seek to 90%. The logged toast reads **Logged S2 E5** and shows **Wrong title?**.
3. Click **Wrong title?** and search "Kingdom". Pick the anime, so the correction runs both ways. The toast reads **Moved to Kingdom**. On `/diary`, the entry sits on the anime. On the live-action `/tv/{id}`, S2 E5 is unchecked, and if that was the only episode, the show is gone from Continue watching.
4. Correct it back to the live-action show. The next heartbeat (≤5 s) changes the profile row without a page reload.
5. In Postgres, `select * from companion_title_override` holds one row per correction, keyed `id:{netflix id}`.
6. Force an ambiguous case: temporarily set `CONFIDENT_LEAD` to 1000 locally, play any show, and confirm the red toast says **Which … is this?** with **Pick the title**. Picking one writes the override and the toast says **Got it**. Revert the constant.

Report each check as pass or fail, with what you saw. Don't mark the plan done if step 3 wasn't run. Say it's pending the user instead.

- [ ] **Step 4: Update AGENTS.md workspace facts** (one sentence, next to the existing Sense Companion auto-log description)

Add: "Companion title matching scores same-name TMDb candidates (`companion-title-match.ts`: season/episode hard rules, runtime, service-in-region, year) and remembers patron corrections in `companion_title_override` (`id:{service id}` or `name:{title}` key); ambiguous titles don't auto-log, and the toast offers a picker."

```bash
git add AGENTS.md
git commit -m "docs: note Companion title matching" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

AGENTS.md already has the user's uncommitted edits. Check `git diff AGENTS.md` first, and ask the user before committing anything that isn't your one line.
