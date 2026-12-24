# Sense Companion: smarter title matching

**Date:** 2026-11-27
**Status:** Draft, awaiting review
**Area:** `apps/server` (Companion routes and libs), `apps/sense-companion` (player scripts, toasts), `packages/db` (one table)

## Problem

Watching *Kingdom* (live-action, Netflix) logged the anime *Kingdom* in the diary.

The matcher in `apps/server/src/lib/companion-now-watching.ts` (`pickCompanionMatch`) does three things wrong:

1. It compares names only. It takes the first TMDb `/search/tv` or `/search/movie` row whose normalized name equals the player title, and TMDb orders those rows by popularity.
2. The pick is cached for 24 hours under `sense:companion:match:v1:{kind}:{title}`. That key is shared by every patron and every service, so one wrong pick repeats for everyone.
3. It ignores facts it already has: season, episode, runtime and service.

The patron cannot fix a wrong match from the extension, so the same mistake happens again next time.

## Goal

Same-name titles resolve to the right TMDb entry without the patron doing anything. When the Companion can't tell titles apart, it asks instead of guessing. One correction from the patron fixes that title for them permanently.

**Success check:** live-action *Kingdom* S2 E5 at about 50 minutes on Netflix resolves to the live-action series, and the anime is not picked.

## Design: three layers

The layers are applied in order. Each one only acts when the layer before it hasn't settled the title.

```
heartbeat ─▶ C. patron correction? ──yes──▶ use it
                 │ no
                 ▼
             B+A. shortlist (global cache) ─▶ hard rules ─▶ score ─▶ patron history
                 │
                 ├─ confident ─▶ match (auto-log allowed)
                 └─ ambiguous ─▶ no match, toast offers the top choices
```

### Layer A: score candidates (server)

New pure module **`apps/server/src/lib/companion-title-match.ts`**. It takes a hint and hydrated candidates and returns `{ match, confidence, alternatives }`, with no I/O. That keeps it unit-testable.

**1. Shortlist.** Search TMDb page 1 for the title. Pass the year when we have one (`year` for movies, `first_air_date_year` for TV). Keep the rows whose normalized `name`/`title` **or** `original_name`/`original_title` equals the player title. Before comparing, strip a leading "the" and any trailing "(2019)"-style year. If nothing matches exactly, keep the top 3 rows, but they can never be "confident" (see 4).

**2. Hydrate** at most 4 shortlisted rows:
- **TV:** `number_of_seasons`, per-season `episode_count`, `episode_run_time`, `first_air_date`, and watch providers. Per-episode runtime comes from `tv-season-cache.ts` when that season is already cached.
- **Movie:** `runtime`, `release_date`, and watch providers.

Use narrow TMDb detail calls with `append_to_response=watch/providers`. Never read whole `tv.tmdb_json` or `movie.tmdb_json` rows (see AGENTS.md DB gotchas).

**3. Hard rules.** A candidate that fails one of these is removed:
- Episode: the reported season is greater than `number_of_seasons` (season 0 / specials is ignored).
- Episode: the reported episode is greater than that season's `episode_count`.
- The hint's `seasonEpisodeCount` (Layer B) differs from that season's `episode_count` by more than 1.
- The hint's `seasonCount` (Layer B) differs from `number_of_seasons` by more than 1. The tolerance allows for a new season appearing on one side first.

**4. Score** the survivors:

| Signal | Points |
|---|---|
| Runtime within 25% of the player duration (episode runtime for TV, film runtime for movies) | +30 |
| Runtime off by more than 50% | −30 |
| Available on the reporting service, flatrate or free, in the patron's watch region | +25 |
| Year known (Layer B) and within 1 of the first-air or release year | +10 |
| Year known and off by more than 1 | −20 |
| Name matched on `name`/`title` rather than only on `original_*` | +5 |
| Popularity tiebreak, `min(10, log10(popularity + 1) * 5)` | 0–10 |

The **patron-history** signal is applied after the global cache, per patron (see Caching). If the patron has a `tv_watch` row or a diary log for a candidate, that candidate wins outright.

TMDb provider ids by service: Netflix 8, Disney+ 337, Prime Video 9 and 119, Apple TV+ 350, Max 1899 and 384, Hotstar 122. They live in one map next to the scorer. `web` players skip this signal.

**5. Confidence.** The result is **confident** when one of these holds:
- exactly one candidate survives the hard rules, with an exact name match;
- patron history picks it;
- its lead over the runner-up is at least 25 points.

Otherwise it is **ambiguous**: `match = null` and `alternatives` holds the top 3 (id, title, year, poster). An ambiguous title never auto-logs. `companionPlaybackReadyToLog` already refuses a null `tmdbId`.

### Layer B: stronger fingerprint from the extension

Add an optional `hints` object to the heartbeat `media`, in the server zod schema, `premid-globals.d.ts`, `shim.ts` and the vendored `index.d.ts`:

```ts
hints?: {
  serviceTitleId?: string;      // the service's id for the show or film (not the episode), ≤ 64 chars
  year?: number;                // first-air or release year
  originalTitle?: string;       // ≤ 300 chars
  seasonCount?: number;         // seasons the service lists
  seasonEpisodeCount?: number;  // episodes in the playing season
}
```

- **Netflix (v1, must have):** the player metadata already has `video.id` (the show/film id used for `/title/{id}`), `video.seasons`, and the playing season's `episodes`. Send `serviceTitleId`, `seasonCount` and `seasonEpisodeCount`, plus `year` if the metadata carries one.
- **Disney+, Prime Video, Apple TV+, Max, Hotstar:** best effort. Send only the fields their scripts already read, and only a `serviceTitleId` that names the show or film, never an episode id. Confirm what each script exposes during planning. A service that exposes nothing sends no `hints`.
- Every field is optional, so older extension builds keep working and fall back to Layer A on the name alone.

`serviceTitleId` changes the **cache key** (below) and the **correction key** (Layer C). The count fields feed the hard rules.

### Layer C: patron corrections

**Storage.** New table `companion_title_override`. It needs a migration, registered in `_journal.json`.

| column | type |
|---|---|
| `user_id` | fk user, cascade delete |
| `provider` | text (`netflix` … `web`) |
| `source_key` | text. `id:{serviceTitleId}` when known, else `name:{normalized title}` |
| `media` | `movie` \| `tv` |
| `tmdb_id` | integer |
| `created_at` | timestamp |

Unique on `(user_id, provider, source_key)`. Writing again replaces the row. This table is read before any search, so a corrected title never hits TMDb again for that patron.

**From the logged toast: "Wrong title?"**
- The heartbeat response gains a top-level `match` field: `{ provider, sourceKey, confident, alternatives }` (the runner-ups from Layer A). The extension attaches it to the logged notice and to the error notice.
- The toast gets a quiet **Wrong title?** action, next to the 0–10 rating, under the message text like the other toast actions.
- It opens a picker inside the same shadow-DOM card. The picker shows the alternatives (poster, title, year) and a **Search** field.
- The Search field calls a new endpoint, **`GET /api/companion/title-search?kind=movie|tv&q=`**. It takes the bearer token, is rate-limited to 20/min per patron, and returns the top 8 rows.
- Picking a title calls **`POST /api/companion/correct-match`** `{ logId, provider, sourceKey, media, tmdbId }`.

**`correct-match` does these steps in order.** Neon HTTP has no transactions.
1. Checks that the log belongs to the patron, isn't removed, and was written in the last 24 hours.
2. Upserts the override for the `provider` + `sourceKey` in the request body. The server returns both in the heartbeat's `match` field, the extension keeps them with the toast, and it sends them back here. Nothing new goes on the `log` row.
3. Moves the log: it sets `tvId`/`movieId` to the new title and keeps season, episode, rating, venue and `watchedAt`. It calls `ensureTvCached` or `ensureMovieCached` first, and stops with 502 if caching fails.
4. For TV, it checks the episode off on the right show. It unchecks it on the wrong show only if no other live log covers that episode. It re-runs `syncTvCompletionLogs` for both shows.
5. Calls `invalidateCommunityStatsForDiaryLog` for both titles, and clears the patron's match cache key so the live profile row and Discord switch on the next heartbeat.

The toast then says **Moved to {Title}**.

**From the ambiguous toast.** The existing red "couldn't match" toast lists the alternatives as choices, plus **Search**. A pick calls **`POST /api/companion/confirm-match`** `{ provider, sourceKey, media, tmdbId }`, which writes only the override. The next heartbeat matches, and auto-log runs as normal once playback passes 90%.

**Undo.** Out of scope for v1. A patron can correct again, or edit the diary on the web.

## Caching

| Key | Scope | Holds | TTL |
|---|---|---|---|
| `sense:companion:match:v2:{provider}:{kind}:{id:…\|name:…}:{year\|-}` | global | hydrated shortlist + base scores, before patron history | 24 h confident / 10 min ambiguous |
| `sense:companion:match-user:v2:{userId}:{same suffix}` | patron | final pick after override + history | 6 h, cleared by correct/confirm |

- Season and episode hard rules run on every heartbeat against the cached shortlist. That is cheap and needs no I/O, so a show cached from one episode still filters correctly for the next.
- Patron history (one indexed query on `tv_watch` + `log`) and the override lookup run only when the per-patron key is missing, so a 5-second heartbeat cadence doesn't touch Neon.
- The `v1` keys simply expire, and nothing reads them.

## Error handling

- TMDb search or detail failure: no match for this tick. Ambiguous results are cached for only 10 minutes so a transient failure doesn't stick, and failures themselves are never cached. A failed hydration drops that candidate from scoring. If every hydration fails, the result is ambiguous, never a guess.
- `correct-match` and `confirm-match` return 404 for someone else's log or a missing log, 400 for a bad body, and 502 when the TMDb cache insert fails. The toast shows the error and leaves the diary unchanged.
- The patron's watch region is unset: the availability signal is skipped. No region is assumed.

## Testing

- **`companion-title-match.test.ts`** (pure, fixture candidates, made-up ids):
  - *Kingdom*: S2 E5, 50 min, Netflix resolves to the live-action fixture (2 seasons, 6 episodes, ~50 min, on Netflix 8). The anime fixture (several seasons, ~24 min, not on Netflix) loses.
  - S7 E1 rules out a 2-season show.
  - A film matched by year.
  - A close score returns ambiguous with alternatives.
  - Patron history overrides runtime.
  - `original_name`-only matches.
  - "The Office" against "Office".
  - No region set.
- **`companion-now-watching.test.ts`**: the override wins with no search, the v2 cache key includes provider and `serviceTitleId`, a 10-minute ambiguous TTL, and the per-patron cache is cleared on correction.
- **Route tests** for `correct-match`, `confirm-match` and `title-search`: ownership, the 24 h window, the TV checkmark move, and rate limits.
- **Extension:** shim and Netflix tests check that `hints` pass through, and toast tests cover **Wrong title?**, the picker and the ambiguous choices.

## Out of scope

- A shared Netflix-id → TMDb-id mapping built from every patron's corrections. Corrections stay private to each patron for now, and could later feed a global map.
- Changing a log's title from the web diary.
- Games and music.
