# Films and shows on one home Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make `/home` Movies the page for films and series, with a hero that can suggest either and a middle card of series in progress.

**Architecture:** The top rail drops TV Shows. `browse=tv` stays the series catalogue address and still highlights Movies. A catalogue pill restores each side from the existing lobby memory. The hero mode lives in `localStorage` and does not touch the address. **Both** compares taste scores from the two for-you pools. **Continue watching** replaces the new-releases card. Week and circle reads stop on this page.

**Tech Stack:** Bun test, TypeScript, Next.js App Router, existing `SegmentedPillToolbar`, existing `tv_watch` rail.

**Spec:** `docs/superpowers/specs/2026-11-05-home-films-and-shows-design.md`

## Global Constraints

- Community, the watchlist **Or continue watching** row, diary, and title pages stay as they are.
- Do not mix films and series in one poster wall.
- Do not put the hero control in the URL.
- Movie and TV TMDb ids overlap. Pins and skips always carry `mediaKind`.
- Never select whole-row `tmdb_json`.
- Catalogue pill moves immediately. The grid catches up. **Continue watching** stays put during that load.
- Hero mode switch replaces the pick in the same card. No second Today slide.
- Copy is English: **Both**, **Films**, **Shows**, **Continue watching**, and “Series picks start after 10 logged shows.”

---

### Task 1: Top rail treats series as Movies

**Files:**
- Modify: `apps/web/src/lib/home-browse-surface.ts`
- Create: `apps/web/src/lib/home-browse-surface.test.ts`
- Modify: `apps/web/src/components/home/home-sticky-chrome.tsx`

**Interfaces:**
- Produces: `homeStickyBrowseActive(surface) => "movies" | "community"`

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/lib/home-browse-surface.test.ts`:

```ts
import { describe, expect, test } from "bun:test";

import { homeStickyBrowseActive } from "./home-browse-surface";

describe("homeStickyBrowseActive", () => {
	test("films and series both highlight Movies", () => {
		expect(homeStickyBrowseActive("movies")).toBe("movies");
		expect(homeStickyBrowseActive("tv")).toBe("movies");
	});

	test("community stays Community", () => {
		expect(homeStickyBrowseActive("community")).toBe("community");
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bun test apps/web/src/lib/home-browse-surface.test.ts`

Expected: FAIL, `homeStickyBrowseActive` is not exported.

- [ ] **Step 3: Write the minimal implementation**

Add to `apps/web/src/lib/home-browse-surface.ts`:

```ts
/** Top rail only. `browse=tv` is still the series grid, and the rail stays on Movies. */
export function homeStickyBrowseActive(
	surface: HomeBrowseSurface,
): "movies" | "community" {
	if (surface === "community") return "community";
	return "movies";
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `bun test apps/web/src/lib/home-browse-surface.test.ts`

Expected: PASS

- [ ] **Step 5: Remove the TV Shows button**

In `apps/web/src/components/home/home-sticky-chrome.tsx`:

- Import `homeStickyBrowseActive`.
- Delete the TV Shows `<button>` (the one whose label is `TV Shows`).
- Movies `aria-pressed` becomes `isHomeLobby && homeStickyBrowseActive(activeBrowse) === "movies"`.
- The sliding pill renders on that same condition.
- Community keeps `homeStickyBrowseActive(activeBrowse) === "community"`.
- Movies `onClick` calls `onBrowseSurfaceSelect("movies")` only when `activeBrowse === "community"`. On films or series it does nothing, so it does not reset the catalogue pill.
- Replace the sr-only sentence with: “Movies opens the film and series catalogue. Community is lists, reviews, and activity.”

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/lib/home-browse-surface.ts apps/web/src/lib/home-browse-surface.test.ts apps/web/src/components/home/home-sticky-chrome.tsx
git commit -m "feat(home): keep Movies selected for the series catalogue"
```

---

### Task 2: Series address uses the three-card stack

**Files:**
- Modify: `apps/web/src/lib/home-lobby-catalogue-layout.ts`
- Modify: `apps/web/src/lib/home-lobby-catalogue-layout.test.ts`

- [ ] **Step 1: Replace the failing expectations**

In `apps/web/src/lib/home-lobby-catalogue-layout.test.ts`, replace the two tests with:

```ts
test("films and series split the hero, continue watching, and catalogue", () => {
	expect(movieHomeUsesSplitContainers("movies", false)).toBe(true);
	expect(movieHomeUsesSplitContainers("tv", false)).toBe(true);
});

test("search and community keep a single lobby card", () => {
	expect(movieHomeUsesSplitContainers("movies", true)).toBe(false);
	expect(movieHomeUsesSplitContainers("tv", true)).toBe(false);
	expect(movieHomeUsesSplitContainers("community", false)).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bun test apps/web/src/lib/home-lobby-catalogue-layout.test.ts`

Expected: FAIL because `browse=tv` still returns false.

- [ ] **Step 3: Accept both catalogue sides**

In `movieHomeUsesSplitContainers`:

```ts
export function movieHomeUsesSplitContainers(
	browse: string,
	catalogueSearchActive: boolean,
): boolean {
	return (browse === "movies" || browse === "tv") && !catalogueSearchActive;
}
```

Update the comment above `HOME_MOVIE_NEW_RELEASES_SHELL_CLASSNAME` so it describes the continue-watching card. Keep the class name. The page still uses it for that middle card.

- [ ] **Step 4: Run the test to verify it passes**

Run: `bun test apps/web/src/lib/home-lobby-catalogue-layout.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/home-lobby-catalogue-layout.ts apps/web/src/lib/home-lobby-catalogue-layout.test.ts
git commit -m "feat(home): use the split lobby for the series catalogue"
```

---

### Task 3: Catalogue Films / Shows pill restores each side

**Files:**
- Create: `apps/web/src/lib/home-catalogue-media.ts`
- Create: `apps/web/src/lib/home-catalogue-media.test.ts`
- Modify: `apps/web/src/components/home/home-browse-surface-context.tsx`
- Modify: `apps/web/src/app/(app)/home/page.tsx`

**Interfaces:**
- Consumes: `buildHomeHrefFromPersisted` from `apps/web/src/lib/home-lobby-persist.ts`
- Produces: `buildCatalogueMediaHref(media, persisted)`

The existing `buildBrowseSurfaceNavigateHref` copies the current `sort` onto the other side. This pill must not use it. Each side already has a slot in `HomeLobbyPersisted`.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/lib/home-catalogue-media.test.ts`:

```ts
import { describe, expect, test } from "bun:test";

import { buildCatalogueMediaHref } from "./home-catalogue-media";
import { emptyHomeLobbyPersisted } from "./home-lobby-persist";

describe("buildCatalogueMediaHref", () => {
	test("films restores the movie slot and omits browse", () => {
		const href = buildCatalogueMediaHref("films", {
			...emptyHomeLobbyPersisted(),
			movies: { sort: "latest", venue: "theaters" },
		});
		expect(href).toBe("/home?sort=latest");
	});

	test("shows restores the series slot", () => {
		const href = buildCatalogueMediaHref("shows", {
			...emptyHomeLobbyPersisted(),
			tv: { sort: "popular", venue: "theaters", run: "completed" },
		});
		expect(href).toBe(
			"/home?browse=tv&sort=popular&run=completed&venue=theaters",
		);
	});

	test("an empty series slot is browse=tv", () => {
		expect(buildCatalogueMediaHref("shows", emptyHomeLobbyPersisted())).toBe(
			"/home?browse=tv",
		);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bun test apps/web/src/lib/home-catalogue-media.test.ts`

Expected: FAIL, module missing.

- [ ] **Step 3: Write the helper**

Create `apps/web/src/lib/home-catalogue-media.ts`:

```ts
import type { HomeLobbyPersisted } from "@/lib/home-lobby-persist";
import { buildHomeHrefFromPersisted } from "@/lib/home-lobby-persist";

export type HomeCatalogueMedia = "films" | "shows";

export function buildCatalogueMediaHref(
	media: HomeCatalogueMedia,
	persisted: HomeLobbyPersisted,
): string {
	return buildHomeHrefFromPersisted(
		persisted,
		media === "shows" ? "tv" : "movies",
	);
}
```

If `run: "upcoming"` is omitted by `buildHomeLobbyHref` because upcoming is the default, change the test expectation to the href that helper actually returns. Read `apps/web/src/lib/home-lobby-url.ts` before changing the helper.

- [ ] **Step 4: Run the test to verify it passes**

Run: `bun test apps/web/src/lib/home-catalogue-media.test.ts`

Expected: PASS

- [ ] **Step 5: Navigate from the pill**

In `HomeBrowseSurfaceProvider`, add `selectCatalogueMedia(media: "films" | "shows")`:

1. `mergePersistFromHomeUrl` for the current `urlBrowse` and current search params.
2. Read persist again.
3. `href = buildCatalogueMediaHref(media, persisted)`.
4. Set `pendingBrowse` to `"tv"` or `"movies"`.
5. Call `navigate(href)`.
6. If the pending side already matches `activeBrowse` and there is no committed search, return without navigating.

Export it on the context value.

- [ ] **Step 6: Render the pill**

In `apps/web/src/app/(app)/home/page.tsx`, on the films and series filter row only (`movieHomeSplit`), pass a leading child ahead of `HomeCatalogSortChips`. Use `SegmentedPillToolbar` from `apps/web/src/components/ui/segmented-pill-toolbar.tsx` with options `films` / `Films` and `shows` / `Shows`. Value is `shows` when `browse === "tv"`, otherwise `films`. `onChange` calls `selectCatalogueMedia`. Community does not get this pill.

The pill is the first control in the leading rail and uses `flex-nowrap`.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/lib/home-catalogue-media.ts apps/web/src/lib/home-catalogue-media.test.ts apps/web/src/components/home/home-browse-surface-context.tsx apps/web/src/app/(app)/home/page.tsx
git commit -m "feat(home): filter the catalogue between films and shows"
```

---

### Task 4: Continue watching replaces new releases

**Files:**
- Modify: `apps/web/src/components/home/home-tv-continue-watching-slot.tsx`
- Modify: `apps/web/src/app/(app)/home/page.tsx`
- Modify: `apps/web/src/components/home/home-continue-watching-rail.tsx` (comment only)

- [ ] **Step 1: Show the rail on both catalogue sides**

In `HomeTvContinueWatchingSlot`, render when `activeBrowse` is `"movies"` or `"tv"` and `items.length > 0`. Community and any other value return null.

Update the file comment. The rail is the middle card on the combined Movies page.

- [ ] **Step 2: Move it into the stack and drop new releases**

In `page.tsx`:

- Delete the `HomeNewReleasesRail` render and its `newReleaseMovies` data, including the now-playing fetch inside `Promise.all`.
- Delete the unused import.
- Where the new-releases card was, render `HomeTvContinueWatchingSlot` inside a section that uses `HOME_MOVIE_NEW_RELEASES_SHELL_CLASSNAME` when `movieHomeSplit && session && continueWatching.length > 0`.
- Remove the older `browse === "tv"` copy of the slot further down so the rail is not rendered twice.
- A failed `fetchTvWatchMeServer` already becomes an empty list. Keep that. Log a failure with `console.error("[home] continue watching fetch failed", error)` before returning `[]`. Do not render an error card.

Leave `apps/web/src/components/home/home-new-releases-rail.tsx` deleted only if nothing else imports it. Watchlist copy is a different component and stays.

- [ ] **Step 3: Check the rail comment**

In `home-continue-watching-rail.tsx`, replace the comment that says the rail is hidden on Movies. It shows on Films and Shows. The watchlist heading override stays.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/home/home-tv-continue-watching-slot.tsx apps/web/src/components/home/home-continue-watching-rail.tsx apps/web/src/app/(app)/home/page.tsx apps/web/src/components/home/home-new-releases-rail.tsx
git commit -m "feat(home): show series in progress between the hero and the catalogue"
```

---

### Task 5: Stop week and circle reads

**Files:**
- Modify: `apps/web/src/lib/today-on-sense-reads.ts`
- Create: `apps/web/src/lib/today-on-sense-reads.test.ts`
- Modify: `apps/web/src/app/(app)/home/page.tsx`

- [ ] **Step 1: Write the failing test**

`startTodayOnSenseReads` calls `cookies()` and the network, so test the pick-only factory instead.

```ts
import { describe, expect, test } from "bun:test";

import { startTodayPickReads } from "./today-on-sense-reads";

describe("startTodayPickReads", () => {
	test("week and circle are already settled and empty", async () => {
		const reads = startTodayPickReads();
		expect(await reads.movie.week).toEqual({ pulse: null, timeZone: "UTC" });
		expect(await reads.movie.circle).toBeNull();
		expect(await reads.tv.week).toEqual({ pulse: null, timeZone: "UTC" });
		expect(await reads.tv.circle).toBeNull();
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bun test apps/web/src/lib/today-on-sense-reads.test.ts`

Expected: FAIL, `startTodayPickReads` is not exported.

- [ ] **Step 3: Add the factory**

```ts
export type TodayPickReads = {
	movie: TodayOnSenseReads;
	tv: TodayOnSenseReads;
};

function settledTodayShell(media: TodayMedia): TodayOnSenseReads {
	return {
		pick: fetchTodayPick(media),
		week: Promise.resolve({ pulse: null, timeZone: "UTC" }),
		circle: Promise.resolve(null),
	};
}

/** Hero only. Week and circle are not requested on the combined Movies page. */
export function startTodayPickReads(): TodayPickReads {
	return {
		movie: settledTodayShell("movie"),
		tv: settledTodayShell("tv"),
	};
}
```

Keep `startTodayOnSenseReads` for any caller outside this page. The home page switches to `startTodayPickReads`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `bun test apps/web/src/lib/today-on-sense-reads.test.ts`

Expected: PASS

- [ ] **Step 5: Use it on the home page**

Replace the `startTodayOnSenseReads(todayMedia)` call in `page.tsx` with `startTodayPickReads()`. Pass `reads.movie` to the movie Today shell and `reads.tv` to the TV prefetch. Do not call `fetchTodayWeek` or `fetchTodayCircle` from this page.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/lib/today-on-sense-reads.ts apps/web/src/lib/today-on-sense-reads.test.ts apps/web/src/app/(app)/home/page.tsx
git commit -m "fix(home): stop loading week and circle on the combined catalogue"
```

---

### Task 6: Hero mode memory and the Both pick

**Files:**
- Create: `apps/web/src/lib/today-hero-media.ts`
- Create: `apps/web/src/lib/today-hero-media.test.ts`
- Create: `apps/web/src/lib/today-both-pick.ts`
- Create: `apps/web/src/lib/today-both-pick.test.ts`
- Modify: `apps/web/src/lib/today-pick-continuity.ts`
- Modify: `apps/web/src/lib/today-pick-continuity.test.ts`

**Interfaces:**
- Produces: `readTodayHeroMedia`, `writeTodayHeroMedia`, `pickBothHero`
- Produces: continuity key `still:today-pick:v1:both`

- [ ] **Step 1: Write the hero-media test**

```ts
import { describe, expect, test } from "bun:test";

import { readTodayHeroMedia, writeTodayHeroMedia } from "./today-hero-media";

function memory() {
	const map = new Map<string, string>();
	return {
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => {
			map.set(key, value);
		},
		removeItem: (key: string) => {
			map.delete(key);
		},
	};
}

describe("today hero media", () => {
	test("missing and unknown values are both", () => {
		const storage = memory();
		expect(readTodayHeroMedia(storage)).toBe("both");
		storage.setItem("still:today-hero-media:v1", "nope");
		expect(readTodayHeroMedia(storage)).toBe("both");
	});

	test("films and shows round-trip", () => {
		const storage = memory();
		writeTodayHeroMedia("shows", storage);
		expect(readTodayHeroMedia(storage)).toBe("shows");
		writeTodayHeroMedia("films", storage);
		expect(readTodayHeroMedia(storage)).toBe("films");
	});
});
```

- [ ] **Step 2: Run it and confirm failure**

Run: `bun test apps/web/src/lib/today-hero-media.test.ts`

Expected: FAIL, module missing.

- [ ] **Step 3: Implement hero media**

```ts
export const TODAY_HERO_MEDIA_KEY = "still:today-hero-media:v1";

export type TodayHeroMedia = "both" | "films" | "shows";

export function readTodayHeroMedia(
	storage: Pick<Storage, "getItem"> | null,
): TodayHeroMedia {
	if (!storage) return "both";
	const raw = storage.getItem(TODAY_HERO_MEDIA_KEY);
	if (raw === "films" || raw === "shows" || raw === "both") return raw;
	return "both";
}

export function writeTodayHeroMedia(
	media: TodayHeroMedia,
	storage: Pick<Storage, "setItem">,
): void {
	storage.setItem(TODAY_HERO_MEDIA_KEY, media);
}
```

- [ ] **Step 4: Write the Both-pick test**

```ts
import { describe, expect, test } from "bun:test";

import { pickBothHero, type ScoredHeroCandidate } from "./today-both-pick";

const film = (tmdbId: number, score: number): ScoredHeroCandidate => ({
	tmdbId,
	mediaKind: "movie",
	score,
});
const show = (tmdbId: number, score: number): ScoredHeroCandidate => ({
	tmdbId,
	mediaKind: "tv",
	score,
});

describe("pickBothHero", () => {
	test("the higher score wins, and a tie keeps the film", () => {
		expect(
			pickBothHero({
				films: [film(1, 4)],
				series: [show(1, 9)],
				seriesGate: "ready",
				skipped: [],
			}),
		).toEqual(show(1, 9));
		expect(
			pickBothHero({
				films: [film(2, 5)],
				series: [show(8, 5)],
				seriesGate: "ready",
				skipped: [],
			}),
		).toEqual(film(2, 5));
	});

	test("few logged shows leaves series out", () => {
		expect(
			pickBothHero({
				films: [film(2, 1)],
				series: [show(8, 99)],
				seriesGate: "few-shows",
				skipped: [],
			}),
		).toEqual(film(2, 1));
	});

	test("a thin series pool leaves series out", () => {
		expect(
			pickBothHero({
				films: [film(2, 1)],
				series: [show(8, 99)],
				seriesGate: "thin-pool",
				skipped: [],
			}),
		).toEqual(film(2, 1));
	});

	test("skip uses media kind because ids overlap", () => {
		expect(
			pickBothHero({
				films: [film(5, 1)],
				series: [show(5, 9)],
				seriesGate: "ready",
				skipped: [{ tmdbId: 5, mediaKind: "tv" }],
			}),
		).toEqual(film(5, 1));
	});

	test("pick another is the next highest remaining title", () => {
		expect(
			pickBothHero({
				films: [film(1, 3), film(2, 1)],
				series: [show(7, 4)],
				seriesGate: "ready",
				skipped: [{ tmdbId: 7, mediaKind: "tv" }],
			}),
		).toEqual(film(1, 3));
	});
});
```

- [ ] **Step 5: Implement `pickBothHero`**

```ts
export type ScoredHeroCandidate = {
	tmdbId: number;
	mediaKind: "movie" | "tv";
	score: number;
};

export type SeriesHeroGate = "ready" | "few-shows" | "thin-pool";

function rank(
	rows: readonly ScoredHeroCandidate[],
	skipped: ReadonlySet<string>,
): ScoredHeroCandidate | null {
	const sorted = [...rows].sort((a, b) => b.score - a.score);
	return sorted.find((row) => !skipped.has(`${row.mediaKind}:${row.tmdbId}`)) ?? null;
}

export function pickBothHero(input: {
	films: readonly ScoredHeroCandidate[];
	series: readonly ScoredHeroCandidate[];
	seriesGate: SeriesHeroGate;
	skipped: readonly { tmdbId: number; mediaKind: "movie" | "tv" }[];
}): ScoredHeroCandidate | null {
	const skipped = new Set(
		input.skipped.map((row) => `${row.mediaKind}:${row.tmdbId}`),
	);
	const film = rank(input.films, skipped);
	const show =
		input.seriesGate === "ready" ? rank(input.series, skipped) : null;
	if (!film) return show;
	if (!show) return film;
	if (show.score > film.score) return show;
	return film;
}
```

- [ ] **Step 6: Add the Both continuity key**

Extend `todayPickContinuityKey` so `media: "both"` returns `still:today-pick:v1:both`. Widen the `media` argument from `"movie" | "tv"` to `"movie" | "tv" | "both"`. Add a test that writing `both` does not replace `still:today-pick:v1` or `still:today-pick:v1:tv`.

Add `skipTodayPickOnMatchingPins(tmdbId, mediaKind, opts)` which calls `skipTodayPickContinuity` for `movie`, `tv`, and `both` only when that pin's `tmdbId` and `mediaKind` match. Test: a film pin and a both pin for the same film both gain the id in `skippedIds`. A series pin for the same number does not.

- [ ] **Step 7: Run the tests**

Run: `bun test apps/web/src/lib/today-hero-media.test.ts apps/web/src/lib/today-both-pick.test.ts apps/web/src/lib/today-pick-continuity.test.ts`

Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/lib/today-hero-media.ts apps/web/src/lib/today-hero-media.test.ts apps/web/src/lib/today-both-pick.ts apps/web/src/lib/today-both-pick.test.ts apps/web/src/lib/today-pick-continuity.ts apps/web/src/lib/today-pick-continuity.test.ts
git commit -m "feat(home): remember the hero mode and choose the stronger pick"
```

---

### Task 7: Send taste score and the series gate

**Files:**
- Modify: `apps/server/src/lib/taste-matched-discovery.ts`
- Modify: `apps/server/src/lib/taste-matched-discovery-tv.ts`
- Modify: `apps/web/src/lib/taste-matched-discovery.ts`
- Test: the server file that already covers `toTasteMatchedDiscoveryPayload` or `buildTasteMatchedDiscoveryForTv`. Search `payloadFromScoredResult` tests before adding a new file.

**Interfaces:**
- Produces: `TasteMatchMovie.score: number` on ranked rows
- Produces: `TasteMatchedDiscoveryPayload.seriesGate?: "ready" | "few-shows" | "thin-pool"`

Movie payloads omit `seriesGate`. TV payloads always set it.

- [ ] **Step 1: Write the failing server test**

Assert that a scored MMR survivor copies `entry.score` onto the movie, and that a TV cold start from `tvTasteIsColdStart` returns `seriesGate: "few-shows"`. A TV pool that reaches `toTasteMatchedDiscoveryPayload` with fewer than 6 movies returns `seriesGate: "thin-pool"`. A ready TV payload returns `seriesGate: "ready"`.

- [ ] **Step 2: Run that test and confirm failure**

Run the bun test path you added.

Expected: FAIL because `score` and `seriesGate` are absent.

- [ ] **Step 3: Attach the fields**

In `payloadFromScoredResult`, copy `entry.score` from the MMR `selected` entry onto each movie. Add `score: number` to the server `TasteMatchMovie` type and the web mirror.

In `scoreTasteMatchedTvCandidates`, the existing few-shows return stays `coldStart: true`. In `buildTasteMatchedDiscoveryForTv`, map that branch to `seriesGate: "few-shows"`. Map the later `movies.length < TASTE_MATCH_MIN_RESULTS` branch to `seriesGate: "thin-pool"`. A non-cold payload gets `seriesGate: "ready"`.

- [ ] **Step 4: Run the test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/lib/taste-matched-discovery.ts apps/server/src/lib/taste-matched-discovery-tv.ts apps/web/src/lib/taste-matched-discovery.ts
git commit -m "feat(taste): expose pick scores and why a series pool is closed"
```

Include the test file in that add.

---

### Task 8: Hero control on the card

**Files:**
- Create: `apps/web/src/components/home/today-hero-media-toolbar.tsx`
- Modify: `apps/web/src/components/home/home-taste-matched-hero.tsx`
- Modify: `apps/web/src/components/home/today-on-sense.tsx`
- Modify: `apps/web/src/app/(app)/home/page.tsx`

- [ ] **Step 1: Toolbar**

`TodayHeroMediaToolbar` is a client component. It reads `localStorage` after mount through `readTodayHeroMedia`. Before mount, the value is `"both"` so the server render matches the default. `onChange` calls `writeTodayHeroMedia` and `onMediaChange`.

Render `SegmentedPillToolbar` with `both` / `Both`, `films` / `Films`, `shows` / `Shows`. One line. `aria-label` is “Today’s pick”.

- [ ] **Step 2: Place it on the hero**

In `home-taste-matched-hero.tsx`, when `isTodayShell`, render the toolbar immediately after `TasteHeroLockupMeta` and before the Watched / Not interested block.

Under the toolbar, when the active mode is `shows` or `both` and `seriesGate === "few-shows"` and a film is on screen, render:

```tsx
<p className="text-pretty text-sm text-pure-white/80">
	Series picks start after 10 logged shows.
</p>
```

Hide that line when the film pool is empty, when the gate is `ready` or `thin-pool`, and when the mode is `films`.

- [ ] **Step 3: Choose the title**

`TodayOnSense` on this page receives `heroMedia` and both pick payloads (`reads.movie.pick` and `reads.tv.pick`).

- `films`: existing movie hero and `still:today-pick:v1`. No TV pin writes.
- `shows` + `ready`: existing series hero and `still:today-pick:v1:tv`. Watched opens Quick Log.
- `shows` + `few-shows`: render the film hero from the movie pin. Do not write `still:today-pick:v1:tv`. Show the line when a film is on screen.
- `shows` + `thin-pool`: existing empty pick. No series line.
- `both`: build candidates with `score` from each payload. `seriesGate` comes from the TV payload, and a missing gate on an empty TV payload is `thin-pool`. Call `pickBothHero`. Store the winner with `writeTodayPickContinuity` using `media: "both"`. A film winner uses the instant Watched save. A series winner opens Quick Log.
- **Pick another** and **Not interested** skip via `skipTodayPickOnMatchingPins` for the title on screen, then resolve the next candidate in the active mode.
- Empty film pool and no series winner: the existing calm empty pick.

Do not slide between two Today pages. One card swaps its pick.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/home/today-hero-media-toolbar.tsx apps/web/src/components/home/home-taste-matched-hero.tsx apps/web/src/components/home/today-on-sense.tsx apps/web/src/app/(app)/home/page.tsx
git commit -m "feat(home): let the hero suggest films, series, or both"
```

---

### Task 9: Browser check

- [ ] **Step 1: Run the unit tests from Tasks 1–7**

Run:

```bash
bun test apps/web/src/lib/home-browse-surface.test.ts apps/web/src/lib/home-lobby-catalogue-layout.test.ts apps/web/src/lib/home-catalogue-media.test.ts apps/web/src/lib/today-on-sense-reads.test.ts apps/web/src/lib/today-hero-media.test.ts apps/web/src/lib/today-both-pick.test.ts apps/web/src/lib/today-pick-continuity.test.ts
```

Expected: PASS

- [ ] **Step 2: Check the page in the browser**

With `bun dev` already serving the web app:

- `/home?sort=popular` shows Movies and Community, no TV Shows pill.
- The catalogue pill is Films. The middle card is Continue watching only when the signed-in patron has a watching row. Guests see the catalogue card and the Films / Shows pill.
- Switching to Shows moves the pill immediately, the address becomes `browse=tv`, and the top pill stays Movies.
- Returning to Films restores the film sort that was left.
- The hero toolbar does not change the address. Both, Films, and Shows each keep their own pick for the day.
- Search replaces the three cards with one results card. Clearing it brings the cards back.
- Community has no hero toolbar, no Continue watching card, and no Films / Shows pill.

Fix anything that fails that list before the last commit. Do not add a new feature in this step.
