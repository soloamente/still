# Episode Night Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Once a day, between 15:00 and 21:00 in their own time zone, people get one inbox notification for the shows they are watching that air that day.

**Architecture:** A new `tv_episode_air` table keeps each followed show's air dates for the next 60 days and the past 14, refreshed from TMDb at most once a day per show. The realtime Worker gets a Cron Trigger every 6 hours that calls `POST /api/jobs/episode-night` with the internal secret. The server refreshes 40 shows per call and returns a cursor. When no shows are left, the same call picks who hears and writes one notification per person, deduplicated by a new `notification.dedupe_key`. The old 21-day `tv-new-episode-sync` job is removed.

**Tech Stack:** Bun, Elysia, Drizzle on Neon (`neon-http`, no transactions), Cloudflare Workers Cron Triggers, Next.js App Router (one small client component).

**Spec:** [`docs/superpowers/specs/2026-12-14-episode-night-design.md`](../specs/2026-12-14-episode-night-design.md), sections 2, 3 and 4. Push, the ask and Settings belong to step 3 and are **not** in this plan.

---

## Decisions this plan makes (spec gaps)

1. **Checked time lives on the show, not on each row.** `tv.episode_air_checked_at` records the last refresh. A show with nothing scheduled then still counts as checked, so it is not fetched four times a day. `tv_episode_air` keeps `tv_id`, `season_number`, `episode_number`, `air_date`. Task 9 updates the spec to match.
2. **"At most 3 episodes behind"** for the episode airing today, season `S` episode `N`:
   - The person must have reached season `S − 1` or later: `tv_watch.last_season >= S − 1`, or `S = 1`.
   - The unwatched episodes of season `S` numbered below `N` must number 3 or fewer.
   - A season premiere (`N = 1`) is therefore 0 behind for anyone who reached the previous season.
3. **Several episodes of one show on the same day** use the season copy: "Slow Horses season 5 airs today" / "Episodes 1 to 6". If they span seasons, the lowest season is named.
4. **More than 3 shows:** the body lists the first 3 by title and adds "and N more".
5. **A late run sends nothing.** The Worker passes the cron's `scheduledTime` as `runAt`. If `runAt` is more than 60 minutes from the server clock, the server refuses with 409. A missed run therefore skips that group for the day, as the spec requires.
6. **The kind stays `tv.new_episode`,** so the existing "New TV episodes" switch keeps controlling it. Its description changes to say it arrives on the day.
7. **Local development:** `bun run dev:jobs` runs the same job function every 6 hours, as it ran the old job.

## Before running the migration

Task 1 writes migration `0059`. **Do not run `bun run db:migrate` until the user approves**, because `DATABASE_URL` may point at the live Neon database. Every other task can be built and tested without the migration, because tests mock the database.

## Files

| File | Change | Responsibility |
|---|---|---|
| `packages/db/src/schema/tv-episode-air.ts` | Create | `tv_episode_air` table |
| `packages/db/src/schema/index.ts` | Modify | export it |
| `packages/db/src/schema/tv.ts` | Modify | `episodeAirCheckedAt` column |
| `packages/db/src/schema/notification.ts` | Modify | `dedupeKey` column and unique index |
| `packages/db/src/schema/profile.ts` | Modify | `timeZone` column |
| `packages/db/src/migrations/0059_episode_night_alerts.sql` | Create | SQL for all of the above |
| `packages/db/src/migrations/meta/_journal.json` | Modify | register 0059 |
| `apps/server/src/lib/local-day.ts` + `.test.ts` | Create | local date and hour in a zone; zone validation |
| `apps/server/src/lib/notification-delivery.ts` | Modify | `dedupeKey`; return whether a row was inserted |
| `apps/server/src/lib/notification-delivery.test.ts` | Create | deduplication tests |
| `apps/server/src/lib/tmdb.ts` | Modify | `tvAirSchedule` request |
| `apps/server/src/lib/episode-air-rows.ts` + `.test.ts` | Create | TMDb payload → rows to store (pure) |
| `apps/server/src/lib/episode-night-recipients.ts` + `.test.ts` | Create | who hears, grouping and copy (pure) |
| `apps/server/src/lib/episode-night-job.ts` | Create | refresh one page; send (database work) |
| `apps/server/src/routes/jobs.ts` + `.test.ts` | Create | `POST /api/jobs/episode-night` |
| `apps/server/src/routes/me-time-zone.ts` + `.test.ts` | Create | `PUT /api/me/time-zone` |
| `apps/server/src/server/app.ts` | Modify | mount both routes |
| `apps/server/src/jobs/run-local-scheduler.ts` (+ test) | Modify | swap the old job for the new one |
| `apps/server/src/jobs/tv-new-episode-sync.ts` | Delete | replaced |
| `apps/realtime/src/index.ts`, `apps/realtime/wrangler.jsonc` | Modify | Cron Trigger calling the server |
| `apps/web/src/components/app/time-zone-sync.tsx` | Create | send the browser's zone when it changes |
| `apps/web/src/app/(app)/layout.tsx` | Modify | mount it for signed-in people |
| `apps/web/src/lib/notification-preferences.ts` | Modify | new description |

Commands used throughout (from the repo root unless stated):

- Server tests: `cd apps/server && bun test <file>`. Test files that call `mock.module("@still/db", …)` affect later files in the same run, so run each new test file on its own first, then the folder.
- Web tests: `cd apps/web && bun test <file>`
- Types: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit` and the same with `apps/web/tsconfig.json`. Known errors that predate this work: server `routes/logs.ts(316,15)`, possibly-undefined errors in `tv-watch-progress-sync.ts` and `routes/tv-watch.ts`; web `diary-lobby-infinite.tsx(62,29)`. Filter output to the files you touched.
- Lint: `./node_modules/.bin/biome check --write <files>`

**Commits:** the working tree holds many uncommitted changes that belong to the user. Commit only if the user asks, and then stage only this plan's files by path. Lefthook can drop partially staged work, so snapshot any partially staged file first.

---

### Task 1: Schema and migration

**Files:**
- Create: `packages/db/src/schema/tv-episode-air.ts`
- Modify: `packages/db/src/schema/index.ts`, `tv.ts`, `notification.ts`, `profile.ts`
- Create: `packages/db/src/migrations/0059_episode_night_alerts.sql`
- Modify: `packages/db/src/migrations/meta/_journal.json`

- [ ] **Step 1: Create the table schema**

```ts
// packages/db/src/schema/tv-episode-air.ts
import { date, index, integer, pgTable, smallint, unique } from "drizzle-orm/pg-core";

import { tv } from "./tv";

/**
 * Air dates of followed shows, 14 days back to 60 days ahead plus the latest
 * aired episode. Rebuilt per show at most once a day by the episode-night job.
 * Readers never touch `tv.tmdb_json`.
 */
export const tvEpisodeAir = pgTable(
	"tv_episode_air",
	{
		tvId: integer("tv_id")
			.notNull()
			.references(() => tv.tmdbId, { onDelete: "cascade" }),
		seasonNumber: smallint("season_number").notNull(),
		episodeNumber: smallint("episode_number").notNull(),
		airDate: date("air_date", { mode: "string" }).notNull(),
	},
	(table) => [
		unique("tv_episode_air_episode_unique").on(
			table.tvId,
			table.seasonNumber,
			table.episodeNumber,
		),
		index("tv_episode_air_date_idx").on(table.airDate),
	],
);
```

Add `export * from "./tv-episode-air";` to `packages/db/src/schema/index.ts`, in alphabetical order with the other exports.

- [ ] **Step 2: Add the columns**

In `packages/db/src/schema/tv.ts`, inside the `tv` columns (import `timestamp` if it isn't already):

```ts
		/** Last episode-night refresh of `tv_episode_air` for this show. */
		episodeAirCheckedAt: timestamp("episode_air_checked_at"),
```

In `packages/db/src/schema/notification.ts`, add the column after `payload`, and the index to the table callback (import `uniqueIndex`):

```ts
    /** Set by jobs that must send at most once, e.g. `episode-night:2026-12-15`. */
    dedupeKey: text("dedupe_key"),
```

```ts
    uniqueIndex("notification_user_dedupe_unique").on(table.userId, table.dedupeKey),
```

Postgres treats NULLs as distinct, so rows without a key are unaffected.

In `packages/db/src/schema/profile.ts`, next to `preferences`:

```ts
		/** IANA zone from the browser, e.g. `Europe/Rome`. Null means UTC. */
		timeZone: text("time_zone"),
```

- [ ] **Step 3: Write the migration**

```sql
-- packages/db/src/migrations/0059_episode_night_alerts.sql
CREATE TABLE IF NOT EXISTS "tv_episode_air" (
	"tv_id" integer NOT NULL REFERENCES "tv"("tmdb_id") ON DELETE CASCADE,
	"season_number" smallint NOT NULL,
	"episode_number" smallint NOT NULL,
	"air_date" date NOT NULL,
	CONSTRAINT "tv_episode_air_episode_unique" UNIQUE ("tv_id", "season_number", "episode_number")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tv_episode_air_date_idx" ON "tv_episode_air" ("air_date");--> statement-breakpoint
ALTER TABLE "tv" ADD COLUMN IF NOT EXISTS "episode_air_checked_at" timestamp;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN IF NOT EXISTS "dedupe_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notification_user_dedupe_unique" ON "notification" ("user_id", "dedupe_key");--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "time_zone" text;
```

- [ ] **Step 4: Register it in the journal**

Append to the `entries` array in `_journal.json`, after `0058_session_geo`:

```json
		{
			"idx": 59,
			"version": "7",
			"when": 1779205500000,
			"tag": "0059_episode_night_alerts",
			"breakpoints": true
		}
```

- [ ] **Step 5: Type-check**

Run: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep -v "logs.ts(316\|tv-watch-progress-sync\|routes/tv-watch.ts"`
Expected: no output.

- [ ] **Step 6: Stop and ask before migrating**

Ask the user: "Migration 0059 adds the `tv_episode_air` table and three nullable columns. Run it on the database in `apps/server/.env`?" Run `bun run db:migrate` only after a yes.

---

### Task 2: Local day in a time zone

**Files:**
- Create: `apps/server/src/lib/local-day.ts`
- Test: `apps/server/src/lib/local-day.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/local-day.test.ts
import { describe, expect, test } from "bun:test";

import { addDays, isValidTimeZone, localDayAt } from "./local-day";

describe("localDayAt", () => {
	test("UTC when the zone is missing", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), null)).toEqual({
			date: "2026-12-15",
			hour: 18,
		});
	});

	test("crosses midnight forwards in Tokyo", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), "Asia/Tokyo")).toEqual({
			date: "2026-12-16",
			hour: 3,
		});
	});

	test("crosses midnight backwards in Los Angeles", () => {
		expect(
			localDayAt(Date.UTC(2026, 11, 15, 6), "America/Los_Angeles"),
		).toEqual({ date: "2026-12-14", hour: 22 });
	});

	test("half-hour zone", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 12), "Asia/Kolkata")).toEqual({
			date: "2026-12-15",
			hour: 17,
		});
	});

	test("follows summer time in Rome", () => {
		expect(localDayAt(Date.UTC(2026, 6, 1, 18), "Europe/Rome").hour).toBe(20);
		expect(localDayAt(Date.UTC(2026, 11, 1, 18), "Europe/Rome").hour).toBe(19);
	});

	test("an invalid zone falls back to UTC", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), "Mars/Base")).toEqual({
			date: "2026-12-15",
			hour: 18,
		});
	});
});

describe("isValidTimeZone", () => {
	test("accepts IANA zones and rejects others", () => {
		expect(isValidTimeZone("Europe/Rome")).toBe(true);
		expect(isValidTimeZone("Mars/Base")).toBe(false);
		expect(isValidTimeZone("")).toBe(false);
		expect(isValidTimeZone("x".repeat(80))).toBe(false);
	});
});

describe("addDays", () => {
	test("moves across a month end", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2026-03-01", -14)).toBe("2026-02-15");
	});
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd apps/server && bun test src/lib/local-day.test.ts`
Expected: FAIL, cannot find module `./local-day`.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/local-day.ts
const MAX_ZONE_LENGTH = 64;

/** True for zones the runtime knows, e.g. `Europe/Rome`. */
export function isValidTimeZone(zone: string): boolean {
	if (!zone || zone.length > MAX_ZONE_LENGTH) return false;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: zone });
		return true;
	} catch {
		return false;
	}
}

export interface LocalDay {
	/** `YYYY-MM-DD` on the person's calendar. */
	date: string;
	/** 0–23 on the person's clock. */
	hour: number;
}

/** Calendar date and hour at `instant` in `zone`; UTC when the zone is missing or unknown. */
export function localDayAt(instant: number, zone: string | null): LocalDay {
	const timeZone = zone && isValidTimeZone(zone) ? zone : "UTC";
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
	}).formatToParts(new Date(instant));
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
	return {
		date: `${get("year")}-${get("month")}-${get("day")}`,
		hour: Number(get("hour")),
	};
}

/** `YYYY-MM-DD` plus `days` (negative to go back). */
export function addDays(day: string, days: number): string {
	const ms = Date.parse(`${day}T00:00:00Z`) + days * 86_400_000;
	return new Date(ms).toISOString().slice(0, 10);
}
```

- [ ] **Step 4: Run them and see them pass**

Run: `cd apps/server && bun test src/lib/local-day.test.ts`
Expected: 8 pass, 0 fail.

---

### Task 3: Deduplicated delivery

**Files:**
- Modify: `apps/server/src/lib/notification-delivery.ts`
- Test: `apps/server/src/lib/notification-delivery.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/notification-delivery.test.ts
import { beforeEach, describe, expect, mock, test } from "bun:test";

let insertedRows: { id: string }[] = [{ id: "ntf_1" }];
const insertValues = mock((_row: Record<string, unknown>) => ({
	onConflictDoNothing: () => ({ returning: async () => insertedRows }),
}));
const publishRealtimeEvent = mock(async () => {});

mock.module("@still/db", () => ({
	db: { insert: () => ({ values: insertValues }) },
	notification: { id: "id" },
	profile: {},
	follow: {},
}));
mock.module("./realtime-publish", () => ({ publishRealtimeEvent }));

const { deliverNotification, readNotificationPrefs } = await import(
	"./notification-delivery"
);
const prefs = readNotificationPrefs(null);

describe("deliverNotification with a dedupe key", () => {
	beforeEach(() => {
		insertValues.mockClear();
		publishRealtimeEvent.mockClear();
	});

	test("stores the key and reports an insert", async () => {
		insertedRows = [{ id: "ntf_1" }];
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			dedupeKey: "episode-night:2026-12-15",
			prefs,
		});
		expect(inserted).toBe(true);
		expect(insertValues.mock.calls[0]?.[0]?.dedupeKey).toBe(
			"episode-night:2026-12-15",
		);
		expect(publishRealtimeEvent).toHaveBeenCalledTimes(1);
	});

	test("a second run with the same key inserts nothing and publishes nothing", async () => {
		insertedRows = [];
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			dedupeKey: "episode-night:2026-12-15",
			prefs,
		});
		expect(inserted).toBe(false);
		expect(publishRealtimeEvent).not.toHaveBeenCalled();
	});

	test("a kind switched off inserts nothing", async () => {
		const inserted = await deliverNotification({
			userId: "u1",
			kind: "tv.new_episode",
			title: "Severance airs today",
			prefs: { ...prefs, "tv.new_episode": false },
		});
		expect(inserted).toBe(false);
		expect(insertValues).not.toHaveBeenCalled();
	});
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd apps/server && bun test src/lib/notification-delivery.test.ts`
Expected: FAIL, `inserted` is `undefined`.

- [ ] **Step 3: Implement**

In `DeliverNotificationInput` add:

```ts
	/** At most one row per user and key; a repeat run inserts nothing. */
	dedupeKey?: string;
```

Replace `deliverNotification`:

```ts
/**
 * Inserts an inbox row when the recipient's prefs allow it. Never throws to callers;
 * logs insert failures so parent actions (comment, follow, like) still succeed.
 * Returns true only when a new row was written.
 */
export async function deliverNotification(
	input: DeliverNotificationInput,
): Promise<boolean> {
	try {
		const prefs = input.prefs ?? (await loadPrefsForUser(input.userId));
		if (
			!isNotificationEnabled(prefs, input.kind, input.userId, input.context)
		) {
			return false;
		}
		const notificationId = makeId("ntf");
		const rows = await db
			.insert(notification)
			.values({
				id: notificationId,
				userId: input.userId,
				kind: input.kind,
				title: input.title,
				body: input.body ?? null,
				payload: input.payload ?? {},
				dedupeKey: input.dedupeKey ?? null,
			})
			.onConflictDoNothing()
			.returning({ id: notification.id });
		if (rows.length === 0) return false;
		void publishRealtimeEvent(userInboxRoomId(input.userId), {
			type: "notification.created",
			notificationId,
			kind: input.kind,
		});
		return true;
	} catch (err) {
		console.error("[notification-delivery]", input.kind, err);
		return false;
	}
}
```

Existing callers `await` it and ignore the result, so they need no change.

- [ ] **Step 4: Run the new and existing tests**

Run: `cd apps/server && bun test src/lib/notification-delivery.test.ts`, then `bun test src/lib`.
Expected: the 3 new tests pass. No other test in `src/lib` changes result compared with before this task.

---

### Task 4: Air dates from TMDb

**Files:**
- Modify: `apps/server/src/lib/tmdb.ts`
- Create: `apps/server/src/lib/episode-air-rows.ts`
- Test: `apps/server/src/lib/episode-air-rows.test.ts`

- [ ] **Step 1: Add the TMDb request**

In `tmdb.ts`, add a type after `TmdbEpisodeSummary`:

```ts
/** `/tv/{id}` fields that say what aired last and what airs next. */
export type TmdbTvAirSchedule = {
	last_episode_to_air?: TmdbEpisodeSummary | null;
	next_episode_to_air?: TmdbEpisodeSummary | null;
};
```

Add to `tmdbApi`, after `tvSeasons`:

```ts
	/** Bare `/tv/{id}` read for its last and next episode — the episode-night refresh. */
	tvAirSchedule(id: number, fetchOpts: TmdbFetchOptions = {}) {
		return tmdb<TmdbTvAirSchedule>(`/tv/${id}`, {}, fetchOpts);
	},
```

- [ ] **Step 2: Write the failing tests**

```ts
// apps/server/src/lib/episode-air-rows.test.ts
import { describe, expect, test } from "bun:test";

import { buildEpisodeAirRows } from "./episode-air-rows";

const ep = (season: number, episode: number, air: string | null) => ({
	id: season * 100 + episode,
	name: `E${episode}`,
	season_number: season,
	episode_number: episode,
	air_date: air,
	still_path: null,
});

const seasonOf = (number: number, episodes: ReturnType<typeof ep>[]) => ({
	id: number,
	name: `Season ${number}`,
	poster_path: null,
	season_number: number,
	episode_count: episodes.length,
	episodes,
});

describe("buildEpisodeAirRows", () => {
	test("keeps the last aired episode when nothing is upcoming", () => {
		expect(
			buildEpisodeAirRows(
				{ last_episode_to_air: ep(3, 8, "2025-05-01"), next_episode_to_air: null },
				null,
				"2026-12-15",
			),
		).toEqual([{ seasonNumber: 3, episodeNumber: 8, airDate: "2025-05-01" }]);
	});

	test("keeps season episodes from 14 days back to 60 days ahead", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(2, 2, "2026-12-08"),
					next_episode_to_air: ep(2, 3, "2026-12-15"),
				},
				seasonOf(2, [
					ep(2, 1, "2026-11-20"),
					ep(2, 2, "2026-12-08"),
					ep(2, 3, "2026-12-15"),
					ep(2, 4, "2027-03-01"),
				]),
				"2026-12-15",
			),
		).toEqual([
			{ seasonNumber: 2, episodeNumber: 2, airDate: "2026-12-08" },
			{ seasonNumber: 2, episodeNumber: 3, airDate: "2026-12-15" },
		]);
	});

	test("keeps the previous finale beside a new season's premiere", () => {
		expect(
			buildEpisodeAirRows(
				{
					last_episode_to_air: ep(4, 6, "2025-01-10"),
					next_episode_to_air: ep(5, 1, "2026-12-20"),
				},
				seasonOf(5, [ep(5, 1, "2026-12-20")]),
				"2026-12-15",
			),
		).toEqual([
			{ seasonNumber: 4, episodeNumber: 6, airDate: "2025-01-10" },
			{ seasonNumber: 5, episodeNumber: 1, airDate: "2026-12-20" },
		]);
	});

	test("drops episodes with no date or a malformed date", () => {
		expect(
			buildEpisodeAirRows(
				{ last_episode_to_air: ep(1, 1, ""), next_episode_to_air: ep(1, 2, null) },
				null,
				"2026-12-15",
			),
		).toEqual([]);
	});
});
```

- [ ] **Step 3: Run them and see them fail**

Run: `cd apps/server && bun test src/lib/episode-air-rows.test.ts`
Expected: FAIL, cannot find module.

- [ ] **Step 4: Implement**

```ts
// apps/server/src/lib/episode-air-rows.ts
import { addDays } from "./local-day";
import type {
	TmdbEpisodeSummary,
	TmdbSeasonDetail,
	TmdbTvAirSchedule,
} from "./tmdb";

export const EPISODE_AIR_DAYS_BACK = 14;
export const EPISODE_AIR_DAYS_AHEAD = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface EpisodeAirRow {
	seasonNumber: number;
	episodeNumber: number;
	airDate: string;
}

function toRow(ep: TmdbEpisodeSummary | null | undefined): EpisodeAirRow | null {
	const airDate = ep?.air_date?.trim() ?? "";
	if (!ep || !DAY.test(airDate)) return null;
	return {
		seasonNumber: ep.season_number,
		episodeNumber: ep.episode_number,
		airDate,
	};
}

/**
 * Rows to store for one show: the latest aired episode, plus the upcoming
 * episode's season inside the window. Sorted by season then episode.
 */
export function buildEpisodeAirRows(
	schedule: TmdbTvAirSchedule,
	upcomingSeason: TmdbSeasonDetail | null,
	today: string,
): EpisodeAirRow[] {
	const from = addDays(today, -EPISODE_AIR_DAYS_BACK);
	const to = addDays(today, EPISODE_AIR_DAYS_AHEAD);
	const byKey = new Map<string, EpisodeAirRow>();
	const add = (row: EpisodeAirRow | null) => {
		if (row) byKey.set(`${row.seasonNumber}:${row.episodeNumber}`, row);
	};

	add(toRow(schedule.last_episode_to_air));
	for (const ep of upcomingSeason?.episodes ?? []) {
		const row = toRow(ep);
		if (row && row.airDate >= from && row.airDate <= to) add(row);
	}
	const next = toRow(schedule.next_episode_to_air);
	if (next && next.airDate <= to) add(next);

	return [...byKey.values()].sort(
		(a, b) =>
			a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
	);
}
```

- [ ] **Step 5: Run them and see them pass**

Run: `cd apps/server && bun test src/lib/episode-air-rows.test.ts`
Expected: 4 pass.

---

### Task 5: Who hears, and what it says

**Files:**
- Create: `apps/server/src/lib/episode-night-recipients.ts`
- Test: `apps/server/src/lib/episode-night-recipients.test.ts`

The database query in Task 6 returns one `EpisodeNightCandidate` per unwatched episode that airs within a day of the run in UTC. Everything else is decided here, so it can be tested without a database.

- [ ] **Step 1: Write the failing tests**

```ts
// apps/server/src/lib/episode-night-recipients.test.ts
import { describe, expect, test } from "bun:test";

import {
	type EpisodeNightCandidate,
	episodeNightCopy,
	pickEpisodeNightGroups,
} from "./episode-night-recipients";

// 18:00 UTC: inside the window for UTC (18h) and Rome (19h), outside it for Tokyo (03h).
const RUN = Date.UTC(2026, 11, 15, 18);

const base: EpisodeNightCandidate = {
	userId: "u1",
	timeZone: "Europe/Rome",
	tvId: 95396,
	showTitle: "Severance",
	seasonNumber: 2,
	episodeNumber: 6,
	airDate: "2026-12-15",
	lastSeason: 2,
	unwatchedBefore: 0,
};

describe("pickEpisodeNightGroups", () => {
	test("one group per person, dated on their own calendar", () => {
		const groups = pickEpisodeNightGroups([base], RUN);
		expect(groups).toHaveLength(1);
		expect(groups[0]?.localDate).toBe("2026-12-15");
	});

	test("skips people outside 15:00 to 21:00", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, timeZone: "Asia/Tokyo" }], RUN),
		).toEqual([]);
	});

	test("skips an episode that airs on another local day", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, airDate: "2026-12-16" }], RUN),
		).toEqual([]);
	});

	test("skips people 4 or more episodes behind", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, unwatchedBefore: 4 }], RUN),
		).toEqual([]);
		expect(
			pickEpisodeNightGroups([{ ...base, unwatchedBefore: 3 }], RUN),
		).toHaveLength(1);
	});

	test("skips people more than one season back", () => {
		expect(
			pickEpisodeNightGroups([{ ...base, lastSeason: 0 }], RUN),
		).toEqual([]);
		expect(
			pickEpisodeNightGroups(
				[{ ...base, seasonNumber: 1, lastSeason: null }],
				RUN,
			),
		).toHaveLength(1);
	});

	test("groups several shows for one person", () => {
		const groups = pickEpisodeNightGroups(
			[
				base,
				{
					...base,
					tvId: 136315,
					showTitle: "The Bear",
					seasonNumber: 4,
					lastSeason: 4,
				},
			],
			RUN,
		);
		expect(groups).toHaveLength(1);
		expect(groups[0]?.shows.map((s) => s.title)).toEqual([
			"Severance",
			"The Bear",
		]);
	});
});

describe("episodeNightCopy", () => {
	const show = (title: string, tvId: number, episodes: [number, number][]) => ({
		tvId,
		title,
		episodes: episodes.map(([seasonNumber, episodeNumber]) => ({
			seasonNumber,
			episodeNumber,
		})),
	});

	test("one show, one episode, never the episode title", () => {
		expect(episodeNightCopy([show("Severance", 95396, [[2, 6]])])).toEqual({
			title: "Severance airs today",
			body: "Season 2, episode 6",
			href: "/tv/95396#tv-section-progress",
		});
	});

	test("one show, a whole season", () => {
		expect(
			episodeNightCopy([
				show("Slow Horses", 95480, [
					[5, 1],
					[5, 2],
					[5, 6],
				]),
			]),
		).toEqual({
			title: "Slow Horses season 5 airs today",
			body: "Episodes 1 to 6",
			href: "/tv/95480#tv-section-progress",
		});
	});

	test("several shows open Home", () => {
		expect(
			episodeNightCopy([
				show("Severance", 1, [[2, 6]]),
				show("The Bear", 2, [[4, 1]]),
				show("Slow Horses", 3, [[5, 2]]),
			]),
		).toEqual({
			title: "3 of your shows air today",
			body: "Severance, The Bear, Slow Horses",
			href: "/home",
		});
	});

	test("more than three shows", () => {
		expect(
			episodeNightCopy([
				show("A", 1, [[1, 1]]),
				show("B", 2, [[1, 1]]),
				show("C", 3, [[1, 1]]),
				show("D", 4, [[1, 1]]),
				show("E", 5, [[1, 1]]),
			]).body,
		).toBe("A, B, C and 2 more");
	});
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd apps/server && bun test src/lib/episode-night-recipients.test.ts`
Expected: FAIL, cannot find module.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/episode-night-recipients.ts
import { localDayAt } from "./local-day";

/** Local hours, inclusive start and exclusive end. Four runs 6 hours apart hit each zone once. */
export const SEND_WINDOW_START_HOUR = 15;
export const SEND_WINDOW_END_HOUR = 21;
/** More unwatched episodes than this before today's one, and the person hears nothing. */
export const MAX_EPISODES_BEHIND = 3;

/** One unwatched episode airing near the run, for one person who follows the show. */
export interface EpisodeNightCandidate {
	userId: string;
	timeZone: string | null;
	tvId: number;
	showTitle: string;
	seasonNumber: number;
	episodeNumber: number;
	airDate: string;
	/** `tv_watch.last_season`; null before anything was watched. */
	lastSeason: number | null;
	/** Unwatched episodes of the same season numbered below this one. */
	unwatchedBefore: number;
}

export interface EpisodeNightShow {
	tvId: number;
	title: string;
	episodes: { seasonNumber: number; episodeNumber: number }[];
}

export interface EpisodeNightGroup {
	userId: string;
	localDate: string;
	shows: EpisodeNightShow[];
}

function isCloseEnough(c: EpisodeNightCandidate): boolean {
	if (c.unwatchedBefore > MAX_EPISODES_BEHIND) return false;
	if (c.seasonNumber <= 1) return true;
	return (c.lastSeason ?? 0) >= c.seasonNumber - 1;
}

function inSendWindow(hour: number): boolean {
	return hour >= SEND_WINDOW_START_HOUR && hour < SEND_WINDOW_END_HOUR;
}

/** Candidates → one group per person whose clock is in the window and whose shows air today. */
export function pickEpisodeNightGroups(
	candidates: readonly EpisodeNightCandidate[],
	runAt: number,
): EpisodeNightGroup[] {
	const groups = new Map<string, EpisodeNightGroup>();
	for (const c of candidates) {
		const local = localDayAt(runAt, c.timeZone);
		if (!inSendWindow(local.hour)) continue;
		if (c.airDate !== local.date || !isCloseEnough(c)) continue;

		const group = groups.get(c.userId) ?? {
			userId: c.userId,
			localDate: local.date,
			shows: [],
		};
		let show = group.shows.find((s) => s.tvId === c.tvId);
		if (!show) {
			show = { tvId: c.tvId, title: c.showTitle, episodes: [] };
			group.shows.push(show);
		}
		show.episodes.push({
			seasonNumber: c.seasonNumber,
			episodeNumber: c.episodeNumber,
		});
		groups.set(c.userId, group);
	}
	return [...groups.values()].map((group) => ({
		...group,
		shows: group.shows.map((show) => ({
			...show,
			episodes: [...show.episodes].sort(
				(a, b) =>
					a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
			),
		})),
	}));
}

const NAMES_SHOWN = 3;

/** Inbox copy. Never names an episode, so it never spoils one. */
export function episodeNightCopy(shows: readonly EpisodeNightShow[]): {
	title: string;
	body: string;
	href: string;
} {
	const [first] = shows;
	const firstEpisode = first?.episodes[0];
	const lastEpisode = first?.episodes.at(-1);
	if (!first || !firstEpisode || !lastEpisode) {
		throw new Error("episodeNightCopy needs a show with an episode");
	}

	if (shows.length === 1) {
		const href = `/tv/${first.tvId}#tv-section-progress`;
		if (first.episodes.length === 1) {
			return {
				title: `${first.title} airs today`,
				body: `Season ${firstEpisode.seasonNumber}, episode ${firstEpisode.episodeNumber}`,
				href,
			};
		}
		return {
			title: `${first.title} season ${firstEpisode.seasonNumber} airs today`,
			body: `Episodes ${firstEpisode.episodeNumber} to ${lastEpisode.episodeNumber}`,
			href,
		};
	}

	const names = shows
		.slice(0, NAMES_SHOWN)
		.map((s) => s.title)
		.join(", ");
	const rest = shows.length - NAMES_SHOWN;
	return {
		title: `${shows.length} of your shows air today`,
		body: rest > 0 ? `${names} and ${rest} more` : names,
		href: "/home",
	};
}
```

- [ ] **Step 4: Run them and see them pass**

Run: `cd apps/server && bun test src/lib/episode-night-recipients.test.ts`
Expected: 10 pass.

---

### Task 6: The job (database work)

**Files:**
- Create: `apps/server/src/lib/episode-night-job.ts`

This file only reads and writes the database. Its decisions are tested in Tasks 2 to 5, and the route test in Task 7 mocks it. It never selects `tv.tmdb_json`.

- [ ] **Step 1: Implement**

```ts
// apps/server/src/lib/episode-night-job.ts
import {
	db,
	profile,
	tv,
	tvEpisodeAir,
	tvWatch,
	tvWatchEpisode,
} from "@still/db";
import { and, asc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { buildEpisodeAirRows } from "./episode-air-rows";
import {
	type EpisodeNightCandidate,
	episodeNightCopy,
	pickEpisodeNightGroups,
} from "./episode-night-recipients";
import { addDays, localDayAt } from "./local-day";
import {
	deliverNotification,
	readNotificationPrefs,
} from "./notification-delivery";
import { tmdbApi } from "./tmdb";

export const EPISODE_NIGHT_PAGE_SIZE = 40;
/** A show refreshed less than this long ago is skipped. */
const REFRESH_AFTER_MS = 20 * 60 * 60_000;
const TMDB_CONCURRENCY = 4;
const FOLLOWING = ["watching", "rewatching"] as const;
const SYNC_LANGUAGE = "en-US";

/** Shows someone follows with alerts on, needing a refresh, after `cursor`. */
async function showsToRefresh(
	cursor: number,
	runAt: number,
): Promise<number[]> {
	const staleBefore = new Date(runAt - REFRESH_AFTER_MS);
	const rows = await db
		.selectDistinct({ tvId: tvWatch.tvId })
		.from(tvWatch)
		.innerJoin(tv, eq(tv.tmdbId, tvWatch.tvId))
		.where(
			and(
				inArray(tvWatch.status, [...FOLLOWING]),
				eq(tvWatch.notifyNewEpisodes, true),
				gt(tvWatch.tvId, cursor),
				or(
					isNull(tv.episodeAirCheckedAt),
					lt(tv.episodeAirCheckedAt, staleBefore),
				),
			),
		)
		.orderBy(asc(tvWatch.tvId))
		.limit(EPISODE_NIGHT_PAGE_SIZE);
	return rows.map((r) => r.tvId);
}

/** One TMDb show request, plus one season request when something is upcoming. */
async function refreshShow(
	tvId: number,
	today: string,
	runAt: number,
): Promise<void> {
	const schedule = await tmdbApi.tvAirSchedule(tvId, {
		language: SYNC_LANGUAGE,
	});
	const nextSeason = schedule.next_episode_to_air?.season_number;
	const season =
		nextSeason == null
			? null
			: await tmdbApi.tvSeasonDetail(tvId, nextSeason, {
					language: SYNC_LANGUAGE,
				});
	const rows = buildEpisodeAirRows(schedule, season, today);

	// neon-http has no transactions: delete then insert. A reader in between sees
	// no dates for this show for a moment, which only delays its alert to the next run.
	await db.delete(tvEpisodeAir).where(eq(tvEpisodeAir.tvId, tvId));
	if (rows.length > 0) {
		await db.insert(tvEpisodeAir).values(rows.map((r) => ({ tvId, ...r })));
	}
	await db
		.update(tv)
		.set({ episodeAirCheckedAt: new Date(runAt) })
		.where(eq(tv.tmdbId, tvId));
}

/** Refresh up to one page. Returns the next cursor, or null when every show is done. */
export async function refreshEpisodeAirPage(
	cursor: number,
	runAt: number,
): Promise<number | null> {
	const ids = await showsToRefresh(cursor, runAt);
	const today = localDayAt(runAt, null).date;
	for (let i = 0; i < ids.length; i += TMDB_CONCURRENCY) {
		await Promise.all(
			ids.slice(i, i + TMDB_CONCURRENCY).map((id) =>
				refreshShow(id, today, runAt).catch((err) =>
					console.error(`[episode-night] refresh tv=${id}`, err),
				),
			),
		);
	}
	return ids.length === EPISODE_NIGHT_PAGE_SIZE ? (ids.at(-1) ?? null) : null;
}

type CandidateRow = EpisodeNightCandidate & {
	preferences: Record<string, unknown> | null;
};

/** Unwatched episodes airing within a day of the run (UTC), for people with alerts on. */
async function loadCandidates(runAt: number): Promise<CandidateRow[]> {
	const utcToday = localDayAt(runAt, null).date;
	return db
		.select({
			userId: tvWatch.userId,
			timeZone: profile.timeZone,
			preferences: profile.preferences,
			tvId: tvWatch.tvId,
			showTitle: tv.title,
			seasonNumber: tvEpisodeAir.seasonNumber,
			episodeNumber: tvEpisodeAir.episodeNumber,
			airDate: tvEpisodeAir.airDate,
			lastSeason: tvWatch.lastSeason,
			unwatchedBefore: sql<number>`(${tvEpisodeAir.episodeNumber} - 1) - (
				select count(*)::int from ${tvWatchEpisode} w
				where w.tv_watch_id = ${tvWatch.id}
				  and w.season_number = ${tvEpisodeAir.seasonNumber}
				  and w.episode_number < ${tvEpisodeAir.episodeNumber}
			)`,
		})
		.from(tvEpisodeAir)
		.innerJoin(tvWatch, eq(tvWatch.tvId, tvEpisodeAir.tvId))
		.innerJoin(tv, eq(tv.tmdbId, tvWatch.tvId))
		.innerJoin(profile, eq(profile.userId, tvWatch.userId))
		.where(
			and(
				inArray(tvWatch.status, [...FOLLOWING]),
				eq(tvWatch.notifyNewEpisodes, true),
				sql`${tvEpisodeAir.airDate} between ${addDays(utcToday, -1)} and ${addDays(utcToday, 1)}`,
				sql`not exists (
					select 1 from ${tvWatchEpisode} w
					where w.tv_watch_id = ${tvWatch.id}
					  and w.season_number = ${tvEpisodeAir.seasonNumber}
					  and w.episode_number = ${tvEpisodeAir.episodeNumber}
				)`,
			),
		);
}

/** Write one inbox row per person. Returns how many rows were really inserted. */
export async function sendEpisodeNight(runAt: number): Promise<number> {
	const candidates = await loadCandidates(runAt);
	const prefsByUser = new Map(
		candidates.map((c) => [c.userId, readNotificationPrefs(c.preferences)]),
	);
	let sent = 0;
	for (const group of pickEpisodeNightGroups(candidates, runAt)) {
		const copy = episodeNightCopy(group.shows);
		const onlyShow = group.shows.length === 1 ? group.shows[0] : undefined;
		const inserted = await deliverNotification({
			userId: group.userId,
			kind: "tv.new_episode",
			title: copy.title,
			body: copy.body,
			dedupeKey: `episode-night:${group.localDate}`,
			prefs: prefsByUser.get(group.userId),
			payload: {
				href: copy.href,
				tvIds: group.shows.map((s) => s.tvId),
				...(onlyShow ? { tvId: onlyShow.tvId } : {}),
			},
		});
		if (inserted) sent += 1;
	}
	return sent;
}

/** One call from the scheduler: refresh a page, or send once every page is done. */
export async function runEpisodeNightStep(
	cursor: number,
	runAt: number,
): Promise<{ cursor: number | null; sent: number }> {
	const next = await refreshEpisodeAirPage(cursor, runAt);
	if (next !== null) return { cursor: next, sent: 0 };
	return { cursor: null, sent: await sendEpisodeNight(runAt) };
}
```

If `tmdbApi`'s fetch options don't accept `language`, check `TmdbFetchOptions` and pass the language the way `tv-season-cache.ts` does.

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep episode-night`
Expected: no output.
Run: `./node_modules/.bin/biome check --write apps/server/src/lib/episode-night-job.ts`
Expected: no errors.

---

### Task 7: The job route and the time zone route

**Files:**
- Create: `apps/server/src/routes/jobs.ts`, `apps/server/src/routes/jobs.test.ts`
- Create: `apps/server/src/routes/me-time-zone.ts`, `apps/server/src/routes/me-time-zone.test.ts`
- Modify: `apps/server/src/server/app.ts`

- [ ] **Step 1: Write the failing job route tests**

```ts
// apps/server/src/routes/jobs.test.ts
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const runEpisodeNightStep = mock(async () => ({ cursor: null, sent: 2 }));
mock.module("../lib/episode-night-job", () => ({ runEpisodeNightStep }));
mock.module("@still/env/server", () => ({
	env: { REALTIME_INTERNAL_SECRET: "s3cret" },
}));

const { jobsRoute } = await import("./jobs");
const app = new Elysia().use(jobsRoute);

function call(body: unknown, auth?: string) {
	return app.handle(
		new Request("http://local/api/jobs/episode-night", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(auth ? { Authorization: auth } : {}),
			},
			body: JSON.stringify(body),
		}),
	);
}

describe("POST /api/jobs/episode-night", () => {
	beforeEach(() => runEpisodeNightStep.mockClear());

	test("refuses a missing secret", async () => {
		const res = await call({ runAt: Date.now(), cursor: 0 });
		expect(res.status).toBe(401);
		expect(runEpisodeNightStep).not.toHaveBeenCalled();
	});

	test("refuses a wrong secret", async () => {
		const res = await call({ runAt: Date.now(), cursor: 0 }, "Bearer nope");
		expect(res.status).toBe(401);
	});

	test("refuses a late run so nothing is sent the next morning", async () => {
		const res = await call(
			{ runAt: Date.now() - 2 * 60 * 60_000, cursor: 0 },
			"Bearer s3cret",
		);
		expect(res.status).toBe(409);
		expect(runEpisodeNightStep).not.toHaveBeenCalled();
	});

	test("runs one step and returns the cursor", async () => {
		const runAt = Date.now();
		const res = await call({ runAt, cursor: 0 }, "Bearer s3cret");
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ cursor: null, sent: 2 });
		expect(runEpisodeNightStep).toHaveBeenCalledWith(0, runAt);
	});
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd apps/server && bun test src/routes/jobs.test.ts`
Expected: FAIL, cannot find module `./jobs`.

- [ ] **Step 3: Implement the job route**

```ts
// apps/server/src/routes/jobs.ts
import { env } from "@still/env/server";
import { constantTimeEqual } from "@still/realtime";
import { Elysia, t } from "elysia";

import { runEpisodeNightStep } from "../lib/episode-night-job";

/** A run whose scheduled time is further than this from now is skipped, never sent late. */
const MAX_RUN_DRIFT_MS = 60 * 60_000;

function authorised(header: string | null | undefined): boolean {
	const secret = env.REALTIME_INTERNAL_SECRET;
	if (!secret || !header?.startsWith("Bearer ")) return false;
	return constantTimeEqual(header.slice(7), secret);
}

/** Scheduled jobs, called by the realtime Worker's Cron Trigger with the internal secret. */
export const jobsRoute = new Elysia({
	prefix: "/api/jobs",
	tags: ["jobs"],
}).post(
	"/episode-night",
	async ({ body, request, status }) => {
		if (!authorised(request.headers.get("Authorization"))) {
			return status(401, "Unauthorized");
		}
		if (Math.abs(Date.now() - body.runAt) > MAX_RUN_DRIFT_MS) {
			return status(409, "Run is too late");
		}
		return runEpisodeNightStep(body.cursor, body.runAt);
	},
	{
		body: t.Object({
			runAt: t.Number(),
			cursor: t.Integer({ minimum: 0 }),
		}),
	},
);
```

- [ ] **Step 4: Run them and see them pass**

Run: `cd apps/server && bun test src/routes/jobs.test.ts`
Expected: 4 pass.

- [ ] **Step 5: Write the failing time zone tests**

First read how `apps/server/src/routes/feedback.test.ts` gives a route a signed-in user, and use the same session mock. The three assertions are:

```ts
// apps/server/src/routes/me-time-zone.test.ts
// (session mock copied from feedback.test.ts; db mocked as below)
const setWhere = mock(async () => {});
mock.module("@still/db", () => ({
	db: { update: () => ({ set: () => ({ where: setWhere }) }) },
	profile: { userId: "user_id" },
}));

describe("PUT /api/me/time-zone", () => {
	beforeEach(() => setWhere.mockClear());

	test("needs a session", async () => {
		expect((await put("Europe/Rome", { signedIn: false })).status).toBe(401);
	});

	test("rejects an unknown zone", async () => {
		expect((await put("Mars/Base", { signedIn: true })).status).toBe(400);
		expect(setWhere).not.toHaveBeenCalled();
	});

	test("stores a known zone", async () => {
		expect((await put("Europe/Rome", { signedIn: true })).status).toBe(200);
		expect(setWhere).toHaveBeenCalledTimes(1);
	});
});
```

where `put(zone, { signedIn })` sends `PUT /api/me/time-zone` with body `{ timeZone: zone }` through `new Elysia().use(meTimeZoneRoute)`, signed in or not using that mock.

Run: `cd apps/server && bun test src/routes/me-time-zone.test.ts`
Expected: FAIL, cannot find module `./me-time-zone`.

- [ ] **Step 6: Implement the time zone route**

```ts
// apps/server/src/routes/me-time-zone.ts
import { db, profile } from "@still/db";
import { eq } from "drizzle-orm";
import { Elysia, t } from "elysia";

import { context } from "../context";
import { isValidTimeZone } from "../lib/local-day";

/** The browser's IANA zone, so day-based alerts land on the person's own calendar. */
export const meTimeZoneRoute = new Elysia({ prefix: "/api/me", tags: ["me"] })
	.use(context)
	.put(
		"/time-zone",
		async ({ body, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (!isValidTimeZone(body.timeZone)) {
				return status(400, "Unknown time zone");
			}
			await db
				.update(profile)
				.set({ timeZone: body.timeZone })
				.where(eq(profile.userId, user.id));
			return { ok: true };
		},
		{ body: t.Object({ timeZone: t.String({ maxLength: 64 }) }) },
	);
```

- [ ] **Step 7: Run the tests**

Run: `cd apps/server && bun test src/routes/me-time-zone.test.ts`
Expected: 3 pass.

- [ ] **Step 8: Mount both routes**

In `apps/server/src/server/app.ts`, import both beside the other routes. Add `.use(meTimeZoneRoute)` after `.use(meSecurityRoute)`, and `.use(jobsRoute)` after `.use(adminAssetsRoute)`.

Run: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep -v "logs.ts(316\|tv-watch-progress-sync\|routes/tv-watch.ts"`
Expected: no output.

---

### Task 8: Remove the old job, schedule the new one

**Files:**
- Delete: `apps/server/src/jobs/tv-new-episode-sync.ts`
- Modify: `apps/server/src/jobs/run-local-scheduler.ts` and its test
- Modify: `apps/realtime/src/index.ts`, `apps/realtime/wrangler.jsonc`

- [ ] **Step 1: Local scheduler**

In `run-local-scheduler.ts`:
- Replace the import of `syncTvNewEpisodeNotifications` with `import { runEpisodeNightStep } from "../lib/episode-night-job";`.
- Rename `tvNewEpisodeMs` to `episodeNightMs` (still `6 * 60 * 60_000`).
- Add above `startLocalJobScheduler`:

```ts
/** Same loop as the Worker's Cron Trigger: page until no cursor is left. */
async function runEpisodeNight(): Promise<void> {
	const runAt = Date.now();
	let cursor: number | null = 0;
	while (cursor !== null) {
		({ cursor } = await runEpisodeNightStep(cursor, runAt));
	}
}
```

- Replace the `tv-new-episode` timer with `safeRun("episode-night", runEpisodeNight)` on `LOCAL_JOB_INTERVALS.episodeNightMs`.

Run: `grep -rn "tvNewEpisode\|tv-new-episode\|TV_EPISODE_SYNC" apps/server apps/web packages --include=*.ts --include=*.tsx --include=*.example`
Update every hit (including `run-local-scheduler.test.ts` and `apps/server/.env.example`) to the new names, or delete it if it only served the old job.

- [ ] **Step 2: Delete the old job**

Delete `apps/server/src/jobs/tv-new-episode-sync.ts`.

Run: `cd apps/server && bun test src/jobs`
Expected: pass.

- [ ] **Step 3: Cron Trigger in the Worker**

In `apps/realtime/wrangler.jsonc`, add at the top level:

```jsonc
	// Every 6 hours. Each time zone's 15:00–21:00 window contains exactly one run.
	"triggers": { "crons": ["0 */6 * * *"] },
```

In `apps/realtime/src/index.ts`, add beside `fetch` in the default export:

```ts
	async scheduled(controller: ScheduledController, env: Env): Promise<void> {
		const runAt = controller.scheduledTime;
		let cursor: number | null = 0;
		// A ceiling well above today's page count, so a server bug cannot loop forever.
		for (let page = 0; page < 200 && cursor !== null; page += 1) {
			const res = await fetch(`${env.SERVER_ORIGIN}/api/jobs/episode-night`, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${env.REALTIME_INTERNAL_SECRET}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({ runAt, cursor }),
			});
			if (!res.ok) {
				console.error("[episode-night] server answered", res.status);
				return;
			}
			({ cursor } = (await res.json()) as { cursor: number | null });
		}
	},
```

If `SERVER_ORIGIN` is missing from the `Env` interface, add it as `string`.

Run: `cd apps/realtime && ../../node_modules/.bin/tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Check the Worker locally**

With `still-server` running and `apps/realtime/.dev.vars` holding `SERVER_ORIGIN=http://localhost:3000` and the same `REALTIME_INTERNAL_SECRET` as `apps/server/.env`:

Start `cd apps/realtime && npx wrangler dev --test-scheduled --port 8790` in the background, then run `curl "http://localhost:8790/__scheduled?cron=0+*/6+*+*+*"`. Stop that wrangler process afterwards.
Expected: the server log shows `POST /api/jobs/episode-night` answering 200 until the cursor is null. This needs migration 0059. If it is not approved yet, expect a 500 from the missing table and record that.

Deploying the Worker with `wrangler deploy` is the production switch. **Ask the user before deploying.**

---

### Task 9: Time zone from the browser, copy, spec

**Files:**
- Create: `apps/web/src/components/app/time-zone-sync.tsx`
- Modify: `apps/web/src/app/(app)/layout.tsx`
- Modify: `apps/web/src/lib/notification-preferences.ts`, `apps/server/src/lib/notification-delivery.ts`
- Modify: `docs/superpowers/specs/2026-12-14-episode-night-design.md`

- [ ] **Step 1: The sync component**

Find the import path first: `grep -rn "export function stillApiOrigin" apps/web/src`.

```tsx
// apps/web/src/components/app/time-zone-sync.tsx
"use client";

import { useEffect } from "react";

import { stillApiOrigin } from "@/lib/still-api-origin"; // use the path grep found

const STORAGE_KEY = "still:time-zone:v1";

/** Sends the browser's time zone when it differs from the last one sent from this device. */
export function TimeZoneSync() {
	useEffect(() => {
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (!zone || localStorage.getItem(STORAGE_KEY) === zone) return;
		void fetch(`${stillApiOrigin()}/api/me/time-zone`, {
			method: "PUT",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ timeZone: zone }),
		})
			.then((res) => {
				if (res.ok) localStorage.setItem(STORAGE_KEY, zone);
			})
			.catch(() => {
				// Retried on the next visit; alerts use UTC meanwhile.
			});
	}, []);
	return null;
}
```

- [ ] **Step 2: Mount it**

In `apps/web/src/app/(app)/layout.tsx`, next to `<InboxRealtimeSubscriber userId={session.user.id} />`, add `{impersonatedBy ? null : <TimeZoneSync />}` and import it. Staff impersonating someone must not write their own zone onto that profile.

- [ ] **Step 3: Description copy**

In both `apps/web/src/lib/notification-preferences.ts` and the server registry in `notification-delivery.ts`, change the `tv.new_episode` description to:

```ts
		description: "On the day a show you're watching airs, once a day.",
```

- [ ] **Step 4: Spec**

In section 2 of the spec, replace the `checked_at` column with: "The last refresh is kept on the show, `tv.episode_air_checked_at`, so a show with nothing scheduled is not fetched again that day." In the Decisions table row "Who hears", add: "Behind means unwatched episodes of the airing season numbered below today's one, and the person must have reached the previous season."

- [ ] **Step 5: Type-check, lint, test**

Run:
- `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -v "diary-lobby-infinite.tsx(62"`
- `./node_modules/.bin/biome check --write <every file this plan touched>`
- `cd apps/server && bun test src/lib src/routes src/jobs`

Expected: no new type errors, Biome clean, and no test result different from before this plan apart from the new tests passing.

---

### Task 10: Check it for real (needs migration 0059)

Only after the user approved Task 1, Step 6.

- [ ] **Step 1: Time zone saved.** Signed in on `http://localhost:3001/home`, the `PUT /api/me/time-zone` request answers 200 once, and not again on reload.
- [ ] **Step 2: Dates filled.** Run the job once locally through the Worker's scheduled endpoint (Task 8, Step 4). The server log shows the refresh, and `tv_episode_air` holds rows for the followed shows. Read them with a `select` only; change nothing.
- [ ] **Step 3: Twice sends once.** Run it a second time. If anything was sent the first time, `sent` is 0 the second time, and the inbox holds one row with key `episode-night:<today>`.
- [ ] **Step 4: Inbox.** If a followed show airs today and the run hour is inside your window, the bell shows "<Show> airs today" with "Season S, episode E", and tapping it opens the show's progress section. If nothing airs today, say so in the report; don't fake data in the user's account.

Report what was seen, what could not be seen, and that nothing is committed.

---

## Self-review against the spec

| Spec requirement (step 2) | Task |
|---|---|
| `tv_episode_air`, 14 days back to 60 ahead plus the latest aired, followed shows only | 1, 4, 6 |
| At most one refresh per show per day; one show request plus one season request when upcoming | 6 |
| Refresh replaces the show's rows | 6 |
| Cron every 6 hours on the realtime Worker, with the shared secret | 7, 8 |
| Pages of 40 shows with a cursor | 6, 8 |
| A missed run never sends late | 7 (409 on drift) |
| Safe to run twice: `dedupe_key` unique per user, `episode-night:<local date>` | 1, 3, 6 |
| All pages read before sending | 6 (send only after the last page) |
| Only today's local date counts; no backlog; old 21-day job removed | 5, 8 |
| `profile.time_zone` from the browser, UTC fallback | 1, 2, 7, 9 |
| Window 15:00–21:00 local, one notification a day, grouped | 5 |
| Watching or rewatching, alerts on, at most 3 behind | 5, 6 |
| Copy for one show, several, a whole season; no episode titles | 5 |
| One show opens its progress section; a group opens Home | 5 |
| Tests: twice sends once, 4+ behind skipped, alerts off respected, missing secret refused | 3, 5, 7 |
| Push, the ask, Settings "On this device", `product_event` records | Step 3 plan, not here |
