# Episode night card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Continue watching shows when each next episode airs, through a live edge around the poster, and checks it off in one tap.

**Architecture:** The server adds `previousAirDate` to the next-episode data it already returns. A pure module turns that into one of four states. A small SVG component draws the edge, and a tile component holds the link and the Watched button. No new table, permission or dependency.

**Tech Stack:** Next.js App Router, React, Tailwind, SVG and CSS, Elysia, Bun test, sonner.

**Design:** `docs/superpowers/specs/2026-12-14-episode-night-design.md`, section 1. This plan covers build step 1 only. Alerts, push and calendar each get their own plan.

## Rules for this repository

- **Do not commit.** The owner commits on request. Several files below already hold their uncommitted work, so a commit would mix the two. Each task ends with a check instead.
- Change only the lines a step names. Never revert, reformat or delete unrelated work.
- Leave `continue-watching-episode-meta.ts` and its test in place even though the rail stops using them. They are not in git, so deleting them cannot be undone. Mention them in the final report.
- `still-web` (port 3001) and `still-server` (port 3000) are already running. Do not stop or restart them.
- Types: run `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit` from the repository root. `npx tsc` inside `apps/web` passes falsely. Unrelated errors exist, so filter to the files you touched.
- Lint: `./node_modules/.bin/biome check --write <files>` from the repository root.

## Files

| File | Responsibility |
|---|---|
| Create `apps/server/src/lib/tv-next-episode.ts` + test | Find the next episode in one season and the air date before it |
| Modify `apps/server/src/lib/tv-season-cache.ts` | Use it in `computeNextEpisode` |
| Modify `apps/web/src/lib/tv-watch-types.ts` | Add `previousAirDate` |
| Create `apps/web/src/lib/episode-night.ts` + test | States, labels, rail order |
| Create `apps/web/src/lib/use-local-day.ts` | The viewer's calendar day |
| Create `apps/web/src/components/home/episode-edge.tsx` | Draw the edge |
| Modify `apps/web/src/signature-effects.css` | Edge colour and motion |
| Create `apps/web/src/components/home/continue-watching-tile.tsx` | One show: poster, text, Watched |
| Modify `apps/web/src/components/home/home-continue-watching-rail.tsx` | Order the tiles and keep their latest state |

---

### Task 1: Return the previous air date

**Files:**
- Create: `apps/server/src/lib/tv-next-episode.ts`
- Test: `apps/server/src/lib/tv-next-episode.test.ts`
- Modify: `apps/server/src/lib/tv-season-cache.ts` (the `NextEpisodePointer` interface and `computeNextEpisode`, at the end of the file)
- Modify: `apps/web/src/lib/tv-watch-types.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import { findNextInSeason } from "./tv-next-episode";

const episode = (episode_number: number, air_date: string | null) => ({
	season_number: 2,
	episode_number,
	name: `Episode ${episode_number}`,
	air_date,
});

describe("findNextInSeason", () => {
	test("returns the next episode and the air date before it", () => {
		const season = {
			episode_count: 3,
			episodes: [
				episode(1, "2026-12-04"),
				episode(2, "2026-12-11"),
				episode(3, "2026-12-18"),
			],
		};
		const result = findNextInSeason(season, new Set(["2:1", "2:2"]), null);
		expect(result.next).toEqual({
			seasonNumber: 2,
			episodeNumber: 3,
			episodeName: "Episode 3",
			airDate: "2026-12-18",
			previousAirDate: "2026-12-11",
			seasonEpisodeCount: 3,
		});
	});

	test("carries the last air date over to the next season", () => {
		const season = { episode_count: 1, episodes: [episode(1, "2026-12-04")] };
		const done = findNextInSeason(season, new Set(["2:1"]), "2025-01-01");
		expect(done).toEqual({ next: null, previousAirDate: "2026-12-04" });
	});

	test("keeps the earlier date when an episode has none", () => {
		const season = {
			episode_count: 2,
			episodes: [episode(1, null), episode(2, "2026-12-18")],
		};
		const result = findNextInSeason(season, new Set(["2:1"]), "2026-11-01");
		expect(result.next?.previousAirDate).toBe("2026-11-01");
	});

	test("uses the larger of the two episode counts", () => {
		const season = { episode_count: 8, episodes: [episode(1, null)] };
		const result = findNextInSeason(season, new Set(), null);
		expect(result.next?.seasonEpisodeCount).toBe(8);
	});
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/server && bun test src/lib/tv-next-episode.test.ts`
Expected: FAIL, cannot find module `./tv-next-episode`.

- [ ] **Step 3: Write the module**

```ts
export interface NextEpisodePointer {
	seasonNumber: number;
	episodeNumber: number;
	episodeName?: string | null;
	airDate?: string | null;
	/** Air date of the episode before this one, in broadcast order. */
	previousAirDate?: string | null;
	/** Catalogue count for that season — used for “season progress” bars in continue-watching UIs. */
	seasonEpisodeCount: number;
}

interface SeasonEpisodes {
	episode_count?: number | null;
	episodes: readonly {
		season_number: number;
		episode_number: number;
		name?: string | null;
		air_date?: string | null;
	}[];
}

/**
 * First unwatched episode of one season. `previousAirDate` is the latest date
 * seen so far: pass it in from the season before, and on to the season after.
 */
export function findNextInSeason(
	season: SeasonEpisodes,
	watched: ReadonlySet<string>,
	previousAirDate: string | null,
): { next: NextEpisodePointer | null; previousAirDate: string | null } {
	let latest = previousAirDate;
	for (const ep of season.episodes) {
		if (!watched.has(`${ep.season_number}:${ep.episode_number}`)) {
			return {
				next: {
					seasonNumber: ep.season_number,
					episodeNumber: ep.episode_number,
					episodeName: ep.name ?? null,
					airDate: ep.air_date ?? null,
					previousAirDate: latest,
					// Prefer the hydrated episode list length (TMDb `episode_count` can disagree slightly).
					seasonEpisodeCount: Math.max(
						season.episodes.length,
						season.episode_count ?? 0,
					),
				},
				previousAirDate: latest,
			};
		}
		latest = ep.air_date ?? latest;
	}
	return { next: null, previousAirDate: latest };
}
```

- [ ] **Step 4: Use it in `tv-season-cache.ts`**

Delete the `NextEpisodePointer` interface there. Add to the imports, and re-export the type:

```ts
import { findNextInSeason, type NextEpisodePointer } from "./tv-next-episode";

export type { NextEpisodePointer };
```

Replace the season loop in `computeNextEpisode`, from `const seasons = …` to the end of the function:

```ts
	const seasons = await getTvSeasonsCached(tvId, language);

	let previousAirDate: string | null = null;
	for (const season of seasons) {
		const detail = await getTvSeasonDetailCached(
			tvId,
			season.season_number,
			language,
		);
		const found = findNextInSeason(detail, watchedSet, previousAirDate);
		if (found.next) return found.next;
		previousAirDate = found.previousAirDate;
	}
	return null;
}
```

- [ ] **Step 5: Add the field to the web type**

In `apps/web/src/lib/tv-watch-types.ts`, inside `TvWatchNextEpisode`, after `airDate`:

```ts
	/** Air date of the episode before this one. Absent on older cached payloads. */
	previousAirDate?: string | null;
```

- [ ] **Step 6: Check**

```bash
cd apps/server && bun test src/lib/tv-next-episode.test.ts
```

Expected: 4 pass.

```bash
./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit | grep -E "tv-next-episode|tv-season-cache|tv-watch"
```

Expected: no output.

---

### Task 2: Work out the state

**Files:**
- Create: `apps/web/src/lib/episode-night.ts`
- Test: `apps/web/src/lib/episode-night.test.ts`
- Create: `apps/web/src/lib/use-local-day.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";

import {
	dayKey,
	episodeNight,
	episodeNightLabel,
	finishesSeason,
	sortByEpisodeNight,
} from "./episode-night";
import type { TvWatchBundle, TvWatchNextEpisode } from "./tv-watch-types";

const TODAY = "2026-12-14";

const next = (
	airDate: string | null,
	previousAirDate: string | null = null,
): TvWatchNextEpisode => ({
	seasonNumber: 2,
	episodeNumber: 6,
	airDate,
	previousAirDate,
	seasonEpisodeCount: 10,
});

const bundle = (title: string, airDate: string | null): TvWatchBundle => ({
	watch: null,
	show: { tmdbId: 1, title, posterPath: null },
	watchedEpisodes: [],
	nextEpisode: airDate === null ? null : next(airDate),
});

describe("dayKey", () => {
	test("reads strings and the Date objects the API client can produce", () => {
		expect(dayKey("2026-12-14")).toBe("2026-12-14");
		expect(dayKey(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14");
	});

	test("rejects anything that is not a day", () => {
		for (const value of [null, undefined, "", "soon", "2026-13-40", new Date("x")])
			expect(dayKey(value)).toBeNull();
	});
});

describe("episodeNight", () => {
	test("fills the edge between the last episode and the next", () => {
		expect(episodeNight(next("2026-12-17", "2026-12-10"), TODAY)).toEqual({
			state: "waiting",
			daysLeft: 3,
			fill: 4 / 7,
		});
	});

	test("has no fill without an earlier date", () => {
		expect(episodeNight(next("2026-12-17"), TODAY)).toMatchObject({ fill: null });
		expect(
			episodeNight(next("2026-12-17", "2026-12-17"), TODAY),
		).toMatchObject({ fill: null });
	});

	test("starts empty when the last episode is dated after today", () => {
		expect(
			episodeNight(next("2026-12-25", "2026-12-18"), TODAY),
		).toMatchObject({ fill: 0 });
	});

	test("is today on the air date, and new for the following week", () => {
		expect(episodeNight(next("2026-12-14"), TODAY).state).toBe("today");
		expect(episodeNight(next("2026-12-13"), TODAY).state).toBe("out");
		expect(episodeNight(next("2026-12-07"), TODAY).state).toBe("out");
		expect(episodeNight(next("2026-12-06"), TODAY).state).toBe("catching-up");
	});

	test("is catching up without a date or a next episode", () => {
		expect(episodeNight(next(null), TODAY).state).toBe("catching-up");
		expect(episodeNight(null, TODAY).state).toBe("catching-up");
	});

	test("counts calendar days across a clock change", () => {
		expect(episodeNight(next("2027-03-29"), "2027-03-27")).toMatchObject({
			daysLeft: 2,
		});
	});
});

test("labels never mention a time", () => {
	const label = (airDate: string) =>
		episodeNightLabel(episodeNight(next(airDate), TODAY));
	expect(label("2026-12-14")).toBe("Today");
	expect(label("2026-12-15")).toBe("Tomorrow");
	expect(label("2026-12-17")).toBe("In 3 days");
	expect(label("2026-12-12")).toBe("New");
	expect(label("2026-01-01")).toBeNull();
});

test("knows when a check finished the season", () => {
	const marked = next(null);
	expect(finishesSeason(marked, { ...marked, episodeNumber: 7 })).toBe(false);
	expect(finishesSeason(marked, { ...marked, seasonNumber: 3 })).toBe(true);
	expect(finishesSeason(marked, null)).toBe(true);
});

test("orders today, new, catching up, then waiting by nearest date", () => {
	const items = [
		bundle("waiting far", "2026-12-30"),
		bundle("catching up 1", "2026-01-01"),
		bundle("waiting near", "2026-12-16"),
		bundle("new", "2026-12-12"),
		bundle("catching up 2", null),
		bundle("today", "2026-12-14"),
	];
	const before = [...items];
	expect(
		sortByEpisodeNight(items, TODAY).map((item) => item.show?.title),
	).toEqual([
		"today",
		"new",
		"catching up 1",
		"catching up 2",
		"waiting near",
		"waiting far",
	]);
	expect(items).toEqual(before);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/web && bun test src/lib/episode-night.test.ts`
Expected: FAIL, cannot find module `./episode-night`.

- [ ] **Step 3: Write `episode-night.ts`**

```ts
import type { TvWatchBundle, TvWatchNextEpisode } from "@/lib/tv-watch-types";

const MS_PER_DAY = 86_400_000;
/** An unwatched episode counts as new for this many days after it airs. */
const NEW_EPISODE_DAYS = 7;

/**
 * Where a show's next episode stands. Days only: the catalogue has air dates,
 * never air times.
 */
export type EpisodeNight =
	/** `fill` is how far the wait has come (0–1), or null without an earlier date. */
	| { state: "waiting"; daysLeft: number; fill: number | null }
	| { state: "today" }
	| { state: "out" }
	| { state: "catching-up" };

/** `YYYY-MM-DD` from a date string, or from the `Date` the API client can turn it into. */
export function dayKey(value: unknown): string | null {
	const text =
		value instanceof Date
			? Number.isNaN(value.getTime())
				? ""
				: value.toISOString()
			: typeof value === "string"
				? value.trim()
				: "";
	const key = /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
	return key && !Number.isNaN(Date.parse(key)) ? key : null;
}

/** Whole days between two keys. Both parse as UTC, so clock changes cannot shift it. */
function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);
}

export function episodeNight(
	next: TvWatchNextEpisode | null,
	today: string,
): EpisodeNight {
	const airs = dayKey(next?.airDate);
	if (!airs) return { state: "catching-up" };

	const daysLeft = daysBetween(today, airs);
	if (daysLeft === 0) return { state: "today" };
	if (daysLeft < 0) {
		return { state: daysLeft >= -NEW_EPISODE_DAYS ? "out" : "catching-up" };
	}

	const previous = dayKey(next?.previousAirDate);
	const wait = previous ? daysBetween(previous, airs) : 0;
	return {
		state: "waiting",
		daysLeft,
		fill: wait > 0 ? Math.max(0, (wait - daysLeft) / wait) : null,
	};
}

export function episodeNightLabel(night: EpisodeNight): string | null {
	if (night.state === "today") return "Today";
	if (night.state === "out") return "New";
	if (night.state === "catching-up") return null;
	return night.daysLeft === 1 ? "Tomorrow" : `In ${night.daysLeft} days`;
}

/**
 * Whether checking `marked` finished its season. `marked` was the first unwatched
 * episode, so the season is done once the next unwatched one is elsewhere. This
 * also covers filling a gap, which an episode count would miss.
 */
export function finishesSeason(
	marked: TvWatchNextEpisode,
	nextAfter: TvWatchNextEpisode | null,
): boolean {
	return nextAfter?.seasonNumber !== marked.seasonNumber;
}

const STATE_ORDER = { today: 0, out: 1, "catching-up": 2, waiting: 3 } as const;

/** Today first, then new, catching up in the order given, then the nearest wait. */
export function sortByEpisodeNight(
	items: readonly TvWatchBundle[],
	today: string,
): TvWatchBundle[] {
	return items
		.map((item) => ({ item, night: episodeNight(item.nextEpisode, today) }))
		.sort((a, b) => {
			if (a.night.state === "waiting" && b.night.state === "waiting") {
				return a.night.daysLeft - b.night.daysLeft;
			}
			return STATE_ORDER[a.night.state] - STATE_ORDER[b.night.state];
		})
		.map(({ item }) => item);
}
```

- [ ] **Step 4: Write `use-local-day.ts`**

```ts
"use client";

import { useSyncExternalStore } from "react";

function localDay(): string {
	const now = new Date();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

/** The server has no local calendar, so the first paint uses the UTC day. */
function utcDay(): string {
	return new Date().toISOString().slice(0, 10);
}

/** A page left open overnight catches up when someone comes back to it. */
function subscribe(onChange: () => void): () => void {
	document.addEventListener("visibilitychange", onChange);
	window.addEventListener("focus", onChange);
	return () => {
		document.removeEventListener("visibilitychange", onChange);
		window.removeEventListener("focus", onChange);
	};
}

/** Today in the viewer's own calendar, as `YYYY-MM-DD`. */
export function useLocalDay(): string {
	return useSyncExternalStore(subscribe, localDay, utcDay);
}
```

- [ ] **Step 5: Check**

```bash
cd apps/web && bun test src/lib/episode-night.test.ts
```

Expected: 11 pass, 0 fail.

---

### Task 3: Draw the edge

**Files:**
- Create: `apps/web/src/components/home/episode-edge.tsx`
- Modify: `apps/web/src/signature-effects.css` (append at the end)

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { type CSSProperties, useEffect, useRef } from "react";

import type { EpisodeNight } from "@/lib/episode-night";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/** Corner of the 1.5rem poster frame, plus the 3px the edge sits outside it. */
const EDGE_RADIUS = 27;

const EDGE_RECT = {
	x: 1,
	y: 1,
	rx: EDGE_RADIUS,
	pathLength: 100,
	style: { width: "calc(100% - 2px)", height: "calc(100% - 2px)" },
} as const;

/**
 * The edge around a poster that shows how close the next episode is: it fills
 * while you wait, a light travels along it on the day, and it stays lit until
 * the episode is watched. Place it inside a `relative` box around the poster.
 */
export function EpisodeEdge({
	night,
	posterUrl,
}: {
	night: EpisodeNight;
	posterUrl: string | null;
}) {
	const svgRef = useRef<SVGSVGElement>(null);
	const sampled = useSearchDialogPeoplePortraitScrimColor(posterUrl);
	const isToday = night.state === "today";

	// The travelling light repaints every frame, so it rests while out of view.
	useEffect(() => {
		const svg = svgRef.current;
		if (!svg || !isToday) return;
		const observer = new IntersectionObserver((entries) => {
			svg.toggleAttribute("data-paused", !entries.at(-1)?.isIntersecting);
		});
		observer.observe(svg);
		return () => observer.disconnect();
	}, [isToday]);

	if (night.state === "catching-up") return null;
	if (night.state === "waiting" && night.fill === null) return null;

	const filled = night.state === "waiting" ? (night.fill ?? 0) * 100 : 100;
	return (
		<svg
			ref={svgRef}
			aria-hidden="true"
			className="episode-edge"
			data-sampled={sampled ? "" : undefined}
			style={
				sampled
					? ({ "--episode-edge-sample": sampled } as CSSProperties)
					: undefined
			}
		>
			<rect {...EDGE_RECT} className="episode-edge-track" />
			{filled > 0 ? (
				<rect
					{...EDGE_RECT}
					className="episode-edge-fill"
					strokeDasharray={filled < 100 ? `${filled} 100` : undefined}
				/>
			) : null}
			{isToday ? (
				<>
					<rect {...EDGE_RECT} className="episode-edge-glow" />
					<rect {...EDGE_RECT} className="episode-edge-light" />
				</>
			) : null}
		</svg>
	);
}
```

- [ ] **Step 2: Append the styles**

```css

/* --- Episode edge --------------------------------------------------------- */

@keyframes episode-edge-travel {
	to {
		stroke-dashoffset: -100;
	}
}

/* 4px outside the poster: 3px of gap and stroke, 1px for round caps. */
.episode-edge {
	position: absolute;
	inset: -4px;
	z-index: 20;
	width: calc(100% + 8px);
	height: calc(100% + 8px);
	overflow: visible;
	pointer-events: none;
	color: var(--foreground);
}

/* The sampled swatch is dark. Keep its hue and set a lightness that reads on the card. */
@supports (color: oklch(from red l c h)) {
	.episode-edge[data-sampled] {
		color: oklch(
			from var(--episode-edge-sample) 0.78 clamp(0.05, c, 0.16) h
		);
	}

	.theme-lobby-light .episode-edge[data-sampled] {
		color: oklch(
			from var(--episode-edge-sample) 0.52 clamp(0.05, c, 0.16) h
		);
	}
}

.episode-edge rect {
	fill: none;
	stroke: currentColor;
	stroke-width: 2;
	stroke-linecap: round;
}

.episode-edge .episode-edge-track {
	opacity: 0.2;
}

.episode-edge .episode-edge-fill {
	transition: stroke-dasharray 400ms ease-out;
}

/* Two strokes: a long faint one behind a short bright one, so the light has soft ends. */
.episode-edge .episode-edge-light,
.episode-edge .episode-edge-glow {
	stroke: color-mix(in oklab, currentColor 25%, white);
	stroke-width: 3;
	stroke-dasharray: 24 76;
	animation: episode-edge-travel 6s linear infinite;
}

.episode-edge .episode-edge-glow {
	opacity: 0.45;
}

/* Starts 8% further along the 6s loop, which centres it inside the glow. */
.episode-edge .episode-edge-light {
	stroke-dasharray: 8 92;
	animation-delay: -0.48s;
}

@media (prefers-reduced-motion: reduce) {
	.episode-edge .episode-edge-fill {
		transition: none;
	}

	.episode-edge :is(.episode-edge-light, .episode-edge-glow) {
		display: none;
	}
}

.episode-edge[data-paused] :is(.episode-edge-light, .episode-edge-glow) {
	animation-play-state: paused;
}

.theme-lobby-light .episode-edge :is(.episode-edge-light, .episode-edge-glow) {
	stroke: color-mix(in oklab, currentColor 45%, black);
}
```

- [ ] **Step 3: Check**

```bash
./node_modules/.bin/biome check --write apps/web/src/components/home/episode-edge.tsx apps/web/src/signature-effects.css apps/web/src/lib/episode-night.ts apps/web/src/lib/episode-night.test.ts apps/web/src/lib/use-local-day.ts
./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit | grep -E "episode-edge|episode-night|use-local-day"
```

Expected: biome reports no errors, and the second command prints nothing.

---

### Task 4: The tile and the Watched button

**Files:**
- Create: `apps/web/src/components/home/continue-watching-tile.tsx`
- Modify: `apps/web/src/components/home/home-continue-watching-rail.tsx`

The poster, the season and episode text and the progress bar move from the rail into the tile. The gold progress bar keeps its current look. The "New" badge on the poster goes, because the text below says it.

- [ ] **Step 1: Write the tile**

```tsx
"use client";

import { cn } from "@still/ui/lib/utils";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { EpisodeEdge } from "@/components/home/episode-edge";
import { MoviePoster } from "@/components/movie/movie-poster";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { continueWatchingSeasonProgressFraction } from "@/lib/continue-watching-season-progress";
import {
	episodeNight,
	episodeNightLabel,
	finishesSeason,
} from "@/lib/episode-night";
import {
	deleteTvWatchEpisode,
	postTvWatchMarkEpisode,
} from "@/lib/still-api-fetch";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import type {
	TvWatchBundle,
	TvWatchNextEpisode,
	TvWatchShowSummary,
} from "@/lib/tv-watch-types";

/** A step under catalogue `poster-ios-corners` (2rem). */
const CONTINUE_RAIL_POSTER_FRAME_CLASSNAME =
	"rounded-[1.5rem] border-0 bg-background";

function SeasonProgress({
	bundle,
	seasonNumber,
}: {
	bundle: TvWatchBundle;
	seasonNumber: number;
}) {
	const progress = continueWatchingSeasonProgressFraction(bundle);
	if (progress == null) return null;
	const percent = Math.round(progress * 100);
	return (
		// Track: explicit tint so the unfilled segment reads on `bg-card` lobbies
		// where `muted` can sit too close to the canvas (filled = gold below).
		<div
			className="h-1 w-full overflow-hidden rounded-full bg-foreground/12 ring-1 ring-foreground/10"
			role="progressbar"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={percent}
			aria-label={`Season ${seasonNumber} progress`}
		>
			<div
				className="h-full rounded-full bg-[#FFD700] transition-[width] duration-200"
				style={{ width: `${percent}%` }}
			/>
		</div>
	);
}

/** Checks one episode off, then offers Undo, or the show page once a season is finished. */
function WatchedButton({
	watchId,
	show,
	next,
	onChange,
	onKeyboardMark,
}: {
	watchId: string;
	show: TvWatchShowSummary;
	next: TvWatchNextEpisode;
	onChange: (bundle: TvWatchBundle) => void;
	/** The button usually goes away once marked, so keyboard focus needs a new home. */
	onKeyboardMark: () => void;
}) {
	const router = useRouter();
	const [saving, setSaving] = useState(false);
	const { seasonNumber, episodeNumber } = next;

	async function undo() {
		const result = await deleteTvWatchEpisode(
			watchId,
			seasonNumber,
			episodeNumber,
		).catch(() => null);
		if (!result?.data) {
			toast.error("Couldn't undo. Open the show to change it.");
			return;
		}
		onChange(result.data);
		// The message outlives this tile, so the rail may have reloaded or gone by now.
		router.refresh();
	}

	async function markWatched(fromKeyboard: boolean) {
		setSaving(true);
		const result = await postTvWatchMarkEpisode(
			watchId,
			seasonNumber,
			episodeNumber,
		).catch(() => null);
		setSaving(false);
		if (!result?.data) {
			toast.error("Couldn't mark the episode. Try again.");
			return;
		}
		onChange(result.data);
		if (fromKeyboard) onKeyboardMark();

		// A finished season is also written to the diary. Unchecking the episode
		// would leave that entry behind, so this links to the show instead of Undo.
		if (finishesSeason(next, result.data.nextEpisode)) {
			toast.success(
				`${show.title} season ${seasonNumber} finished. It's in your diary.`,
				{
					action: {
						label: "Open show",
						onClick: () => router.push(`/tv/${show.tmdbId}`),
					},
				},
			);
			return;
		}
		toast.success(`${show.title} episode ${episodeNumber} watched`, {
			action: { label: "Undo", onClick: () => void undo() },
		});
	}

	return (
		<button
			type="button"
			disabled={saving}
			onClick={(event) => void markWatched(event.detail === 0)}
			aria-label={`Mark ${show.title} season ${seasonNumber} episode ${episodeNumber} watched`}
			className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-background font-medium text-foreground text-sm transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none"
		>
			<Check className="size-4" aria-hidden />
			Watched
		</button>
	);
}

/** One show in Continue watching: its poster, where the next episode stands, and Watched. */
export function ContinueWatchingTile({
	bundle,
	show,
	today,
	priority,
	onChange,
}: {
	bundle: TvWatchBundle;
	show: TvWatchShowSummary;
	/** The viewer's calendar day, `YYYY-MM-DD`. */
	today: string;
	priority: boolean;
	onChange: (bundle: TvWatchBundle) => void;
}) {
	const linkRef = useRef<HTMLAnchorElement>(null);
	const next = bundle.nextEpisode;
	const night = episodeNight(next, today);
	const label = episodeNightLabel(night);
	const posterUrl = tmdbPosterUrlFromPath(show.posterPath, "w500");
	const canMark = night.state === "today" || night.state === "out";
	const name = [
		show.title,
		next ? `season ${next.seasonNumber}, episode ${next.episodeNumber}` : null,
		label,
	]
		.filter(Boolean)
		.join(", ");

	return (
		<div className="flex w-[8.25rem] shrink-0 flex-col gap-2 sm:w-36">
			<Link
				ref={linkRef}
				href={`/tv/${show.tmdbId}`}
				aria-label={name}
				className={cn(
					cataloguePosterHoverShellClassName(),
					"flex flex-col gap-2",
				)}
			>
				<div className="relative">
					<MoviePoster
						avatarGroupItem={false}
						className="w-full"
						frameClassName={CONTINUE_RAIL_POSTER_FRAME_CLASSNAME}
						hoverEffect="elevation"
						linkable={false}
						listingKind="tv"
						movieId={show.tmdbId}
						posterScrim="none"
						posterUrl={posterUrl}
						priority={priority}
						showTitle={false}
						title={show.title}
					/>
					<EpisodeEdge night={night} posterUrl={posterUrl} />
				</div>
				{next ? (
					<div className="flex min-w-0 flex-col gap-1.5 px-0.5">
						<p className="truncate text-[0.65rem] text-muted-foreground leading-none tracking-wide">
							Season {next.seasonNumber}
							{label ? `, episode ${next.episodeNumber}` : null}
						</p>
						<p className="min-w-0 font-semibold text-foreground text-sm leading-tight">
							{label ?? `Episode ${next.episodeNumber}`}
						</p>
						{night.state === "catching-up" ? (
							<SeasonProgress bundle={bundle} seasonNumber={next.seasonNumber} />
						) : null}
					</div>
				) : null}
			</Link>
			{canMark && next && bundle.watch ? (
				<WatchedButton
					watchId={bundle.watch.id}
					show={show}
					next={next}
					onChange={onChange}
					onKeyboardMark={() => linkRef.current?.focus()}
				/>
			) : null}
		</div>
	);
}
```

- [ ] **Step 2: Replace the rail with this**

The props, heading and fades stay the same. Two layout changes make room for the edge: the outer box gains `-mx-1` and the scroller `px-1`, so the 4px edge is not clipped and the first poster still lines up with the heading.

```tsx
"use client";

import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { ContinueWatchingTile } from "@/components/home/continue-watching-tile";
import { CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME } from "@/lib/catalogue-poster-hover";
import { sortByEpisodeNight } from "@/lib/episode-night";
import {
	HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
	HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import type { TvWatchBundle } from "@/lib/tv-watch-types";
import { useHorizontalScrollFades } from "@/lib/use-horizontal-scroll-fades";
import { useLocalDay } from "@/lib/use-local-day";

/**
 * Signed-in **TV** lobby rail — active `tv_watch` rows with next-episode caption (Mobbin-style horizontal strip).
 * Shows on Films and Shows on `/home`.
 */
export function HomeContinueWatchingRail({
	items,
	heading = "Continue watching",
	episodeCaption: _episodeCaption = "full",
	titleLines: _titleLines = 1,
}: {
	items: TvWatchBundle[];
	/** Section label — watchlist uses “Or continue watching”. */
	heading?: string;
	/** Reserved — episode copy lives under the poster. */
	episodeCaption?: "full" | "code";
	titleLines?: 1 | 2;
}) {
	const router = useRouter();
	const today = useLocalDay();
	const scrollRef = useRef<HTMLDivElement>(null);

	// Sorted from the loaded rows only, so a tile never moves under the finger
	// that just marked it watched.
	const ordered = useMemo(
		() => sortByEpisodeNight(items, today),
		[items, today],
	);
	// Changes belong to the rows they were made on: newly loaded rows replace them.
	const [changes, setChanges] = useState<{
		items: TvWatchBundle[];
		byId: Record<string, TvWatchBundle>;
	}>({ items, byId: {} });
	const changed = changes.items === items ? changes.byId : {};
	const hasChanges = useRef(false);

	const handleChange = useCallback(
		(bundle: TvWatchBundle) => {
			const id = bundle.watch?.id;
			if (!id) return;
			hasChanges.current = true;
			setChanges((prev) => ({
				items,
				byId: { ...(prev.items === items ? prev.byId : {}), [id]: bundle },
			}));
		},
		[items],
	);

	// Visited pages stay cached for two minutes (`staleTimes`), so after a change,
	// leaving or switching filters and back would show the rows from before.
	useEffect(() => {
		void items;
		return () => {
			if (!hasChanges.current) return;
			hasChanges.current = false;
			router.refresh();
		};
	}, [router, items]);

	const railContentKey = useMemo(
		() =>
			ordered
				.map((b) => `${b.watch?.id ?? ""}:${b.show?.tmdbId ?? ""}`)
				.join("\0"),
		[ordered],
	);
	const { showStartFade, showEndFade } = useHorizontalScrollFades(
		scrollRef,
		ordered.length > 0,
		railContentKey,
	);

	if (ordered.length === 0) return null;

	return (
		<section aria-label={heading} className="shrink-0 space-y-2.5">
			<h2 className="font-semibold text-foreground text-sm tracking-tight sm:text-base">
				{heading}
			</h2>
			{/*
			 * Scroll on a wrapper, not on `.t-avatar-group`. The scroller's top and side
			 * insets are room for the episode edge and the hover lift. The negative margins here
			 * cancel them, so tiles stay aligned with the heading without being clipped.
			 */}
			<div className="relative -mx-1 -mt-3 min-w-0 overflow-hidden">
				<div
					aria-hidden
					className={cn(
						HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
						"transition-opacity duration-200 motion-reduce:transition-none",
						showStartFade ? "opacity-100" : "opacity-0",
					)}
				/>
				<div
					aria-hidden
					className={cn(
						HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
						"transition-opacity duration-200 motion-reduce:transition-none",
						showEndFade ? "opacity-100" : "opacity-0",
					)}
				/>
				<div
					ref={scrollRef}
					className={cn(CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME, "mt-0 px-1")}
					data-lenis-prevent-wheel
				>
					<CataloguePosterGroup className="flex w-max gap-2.5">
						{ordered.map((item, index) => {
							const bundle = changed[item.watch?.id ?? ""] ?? item;
							const show = bundle.show ?? item.show;
							if (!show) return null;
							return (
								<ContinueWatchingTile
									key={item.watch?.id ?? show.tmdbId}
									bundle={bundle}
									show={show}
									today={today}
									priority={index < 4}
									onChange={handleChange}
								/>
							);
						})}
					</CataloguePosterGroup>
				</div>
			</div>
		</section>
	);
}
```

- [ ] **Step 3: Check**

```bash
./node_modules/.bin/biome check --write apps/web/src/components/home/continue-watching-tile.tsx apps/web/src/components/home/home-continue-watching-rail.tsx
./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit | grep -E "components/home/(continue|home-continue|home-tv|episode)|watchlist-lobby-top"
```

Expected: no biome errors, and no output from the second command.

---

### Task 5: Look at it and try it

**Files:**
- Create, then delete: `apps/web/src/app/zz-episode-night-preview/page.tsx`

- [ ] **Step 1: Make a temporary page with every state**

```tsx
"use client";

import { Suspense } from "react";
import { HomeContinueWatchingRail } from "@/components/home/home-continue-watching-rail";
import type { TvWatchBundle } from "@/lib/tv-watch-types";

// TEMPORARY verification page — delete before finishing.
function day(offset: number): string {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function show(
	id: string,
	title: string,
	airs: number,
	previous: number | null,
	episodeNumber: number,
	poster: boolean,
): TvWatchBundle {
	return {
		watch: {
			id,
			userId: "preview",
			tvId: 2734,
			status: "watching",
			progressMode: "episode",
			lastSeason: 2,
			lastEpisode: episodeNumber - 1,
			notifyNewEpisodes: true,
			startedAt: day(-60),
			statusChangedAt: day(-60),
		},
		show: {
			tmdbId: 2734,
			title,
			posterPath: poster ? "/pHNhUwSXuDQ9jPZOCb8SgJaQZsc.jpg" : null,
		},
		watchedEpisodes: [],
		nextEpisode: {
			seasonNumber: 2,
			episodeNumber,
			airDate: day(airs),
			previousAirDate: previous === null ? null : day(previous),
			seasonEpisodeCount: 10,
		},
	};
}

const ITEMS = [
	show("wait-near", "Tomorrow", 1, -6, 6, true),
	show("wait-mid", "In 3 days", 3, -4, 6, true),
	show("wait-premiere", "Premiere", 20, null, 1, true),
	show("behind", "Catching up", -90, -97, 3, true),
	show("out", "Out", -2, -9, 6, true),
	show("today", "Today", 0, -7, 6, true),
	show("no-poster", "No poster", 0, -7, 10, false),
];

export default function Page() {
	return (
		<div className="min-h-svh bg-background p-6">
			<div className="rounded-[2rem] bg-card p-6">
				<Suspense>
					<HomeContinueWatchingRail items={ITEMS} />
				</Suspense>
			</div>
		</div>
	);
}
```

- [ ] **Step 2: Check the states at `http://localhost:3001/zz-episode-night-preview`**

At 1280×900 and 390×844, in a dark theme and in `theme-lobby-light`:

- Order: Today, No poster, Out, Catching up, Tomorrow, In 3 days, Premiere.
- The edge follows the poster corner with an even gap, and is not clipped at the first tile or at the top.
- The edge starts at the top left and fills clockwise. Premiere has text and no edge.
- The light only moves on the two Today tiles, and stops when they are scrolled out of view.
- "No poster" falls back to the foreground colour.
- Hovering lifts the poster and its edge together.
- With reduced motion, Today is full and still.
- The console has no hydration warning.

- [ ] **Step 3: Check Watched with faked responses**

Intercept `**/api/tv-watch/*/episodes` in the browser test so nothing reaches the database.

- POST returns the same bundle with `episodeNumber: 7`, `airDate: day(7)`, `previousAirDate: day(0)`: the Today tile becomes "In 7 days" in place, without moving, and Undo appears.
- Undo sends DELETE for episode 6 and the tile returns to "Today".
- POST returns 500: the tile does not change and the error appears.
- "No poster", with a response whose next episode is in season 3: the message says the season is in the diary and offers **Open show**, not Undo.
- The button works from the keyboard and does not open the show.

- [ ] **Step 4: Check the real rail, signed in**

Ask the owner to sign in, in the app's browser. Look at `/home` and `/saved?section=watchlist`. Marking an episode writes to their real library, so do not press Watched there without asking. If they agree: mark one, open the show, go back, and confirm the rail shows the new state.

- [ ] **Step 5: Delete the temporary page and run the final checks**

Delete `apps/web/src/app/zz-episode-night-preview/`. Leave the other `zz-` pages: they belong to the owner.

```bash
cd apps/web && bun test src/lib
cd ../server && bun test src/lib/tv-next-episode.test.ts
```

Expected: the new tests pass. Five older web tests already fail and are unrelated: `formatActivityWatchTimestamp` (2), `retiredCatalogueRedirectUrl`, `SenseLiquid presets`, and one more.

- [ ] **Step 6: Report**

Say what was seen in the browser, what was only tested with faked responses, that nothing is committed, and that `continue-watching-episode-meta.ts` is no longer used.
