# Franchise watch order on film and series detail

**Date:** 2026-12-02 · **Status:** approved (brainstorm) · **Surfaces:** `/movies/[id]`, `/tv/[id]` (About tab)

## Goal

On a film or series detail page, show the other entries of its franchise (prequels, sequels, spin-offs, related series) with the current title marked, and let the patron switch between watch orders: **Release**, **Saga order**, **Chronological**, **Author's intended** — each only when the data supports it.

## Research summary (2026-12-02)

| Source | Covers | Order it gives | Reliability |
| --- | --- | --- | --- |
| TMDb `belongs_to_collection` + `/collection/{id}` | Films only | Release (by date) | Good; already in `movie.tmdb_json` |
| Wikidata P179 *part of the series* + qualifier P1545 *series ordinal* | Films + series (P4947 / P4983 TMDb ids) | Per-series numbering — saga order in Star Wars (Ep. I = 1, *A New Hope* = 4), release order in MCU | Good membership; ordinal meaning varies; titles sit in nested series (MCU · Phase Three · Infinity Saga) |
| Wikidata P8345 *media franchise* + P2512 *spin-off* | Films + series (Breaking Bad → Better Call Saul, El Camino; Star Wars 28 films / 26 series) | None | Good membership; series rarely have P179 |
| Wikidata P155 / P156 *follows / followed by* | Some | Pairwise | **Unreliable** (*A New Hope* "followed by" the Holiday Special) — not used |
| Trakt | — | No chronology field, user lists only | Not used |

In-story **chronological** and **author's intended** orders exist in no open structured source → curated data.

## Decisions

- **Data:** automatic groups + a small curated JSON file in the repo (no DB migration, no staff UI).
- **Placement:** About tab section **Watch order**, after Cast & Crew / Awards and before Posters, with a right-rail section-nav entry. Hidden when the title has no franchise.
- **Layout:** horizontal numbered poster rail (`CataloguePosterTile`), current title highlighted, signed-in **seen marks** and **You've seen N of M**.
- **Grouping:** up to 3 groups per title, default the tightest; a selector switches between them.

## Groups

Collected in priority order and deduplicated: groups with the same member set or the same normalized name (e.g. *The Avengers Collection* vs Wikidata *Avengers*) collapse, and the higher-priority group wins. Capped at 4; groups with fewer than 2 entries are dropped. From Wikidata only the **smallest** and **largest** remaining groups are kept, giving a tight series plus the wide universe (e.g. MCU Phase Three + MCU):

1. **Curated** — `apps/server/src/lib/franchise-curated-orders.ts` (typed TS module) entry containing the title.
2. **TMDb collection** (films) — `belongs_to_collection.id` read as a scoped JSON path from `movie.tmdb_json`, expanded with TMDb `/collection/{id}`.
3. **Wikidata series** — every P179 series of the title (by P4947 / P4983), members with TMDb ids, P1545 ordinals.
4. **Wikidata franchise** — P8345 franchises of the title; members with TMDb ids. Groups with more than 60 entries are skipped (too broad to be a watch order). P2512 spin-off links turned out unnecessary because P8345 already links Breaking Bad, Better Call Saul and El Camino.

Default group: the first (curated, else TMDb collection). Label: curated name, TMDb collection name, or Wikidata label. A `SegmentedPillToolbar` switches groups.

## Orders

| Order | Shown when | Source |
| --- | --- | --- |
| Release | always | entry release / first-air date; undated + upcoming last |
| Saga order | Wikidata series where every member has a numeric P1545 and the order differs from release | Wikidata |
| Chronological | curated group defines it | curated |
| Author's intended | curated group defines it (with optional note, e.g. creator recommendation) | curated |

The `SegmentedPillToolbar` is hidden when only one order exists.

## Curated file

```json
{
  "franchises": [
    {
      "id": "star-wars-saga",
      "name": "Star Wars",
      "orders": {
        "chronological": ["movie:1893", "movie:1894"],
        "intended": { "note": "…", "entries": ["movie:11", "movie:1891"] }
      }
    }
  ]
}
```

Stored as `CURATED_FRANCHISES` in the TS module above, same shape. Entries are `kind:tmdbId` keys. Members are the union of the order lists.

Initial set (ids checked against Wikidata on 2026-12-02):
- **Star Wars**: films plus series, with chronological order and Lucas's Episodes I–IX as author's intended.
- **Marvel's Infinity Saga**: Marvel's official timeline.
- **Wizarding World**.
- **Middle-earth**.
- **Breaking Bad universe**.

Narnia was dropped because its three films are already in story order. X-Men is deferred because its timeline is disputed.

## API

`GET /api/movies/:id/franchise` and `GET /api/tv/:id/franchise` →

```ts
type FranchiseEntry = {
  kind: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterPath: string | null;
  date: string | null; // ISO yyyy-mm-dd
};
type FranchiseOrder = {
  kind: "release" | "saga" | "chronological" | "intended";
  note?: string;
  keys: string[]; // `${kind}:${tmdbId}`
};
type FranchiseGroup = {
  id: string; // "curated:star-wars-saga" | "tmdb:10" | "wd:Q22092344"
  name: string;
  source: "curated" | "tmdb" | "wikidata";
  entries: FranchiseEntry[];
  orders: FranchiseOrder[];
};
type FranchiseResponse = { groups: FranchiseGroup[]; seenKeys: string[] };
```

- Entry metadata from `movie` / `tv` tables (title, poster path, release / first-air date columns — never whole-row or `tmdb_json`); missing titles via light TMDb `/movie|tv/{id}` (4 concurrent, max 60).
- Response cached in Redis `sense:franchise:{kind}:{id}:v1` for 7 days (in-process map when Redis is unset). Wikidata timeout 5s → its groups omitted; TMDb collection failure → that group omitted; never 500 for missing data — `{ groups: [] }`.
- Public (no session needed). `seenKeys` (entries with a live diary log) is added per request for signed-in patrons and never cached.

## UI

`components/movie/listing-watch-order-section.tsx` is a client component under `MovieDetailBodySection` id `movie-section-watch-order`. It fetches after mount, so it never delays first paint, and is rendered by `MovieDetailAboutAsync` and `TvDetailAboutPanel`. The right-rail legend lists **Watch order** as an `optional` item, shown only while the section is mounted.

- Header **Watch order**; group selector chips when >1 group; `SegmentedPillToolbar` for orders.
- Rail of `CataloguePosterTile` with a number badge, year and **Film / Series** label; current title marked **You're here** and centered horizontally. The current title's tile uses `surface="drawer"` so it doesn't claim the hero's view-transition name a second time.
- Signed in: seen check on logged entries + **You've seen N of M** in the header.

## Testing

Bun unit tests for group building (dedup, cap, size floor), order availability (saga only when numbered and different from release), release sorting (undated last), curated lookup. Browser check: *The Phantom Menace* (curated + saga), *Avengers: Endgame* (several groups), *Breaking Bad* (series + film spin-off), a standalone film (hidden).

## Out of scope

Staff editing of curated orders, profile-level franchise progress, notifications for new franchise entries, games.
