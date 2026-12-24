# Game detail: cast, media and the TwelveLabs look

**Date:** 2026-11-30 · **Status:** approved in brainstorm, awaiting spec review
**Builds on:** `2026-11-11-games-design.md`

## Goal

Game detail pages show who plays whom (cast and crew), every Steam trailer and gameplay clip, and a new visual language borrowed from twelvelabs.io. The look ships on game pages first. Its shared pieces live in `packages/ui` so film, TV and person pages can adopt them later.

## Decisions

| Topic | Decision |
|---|---|
| Design scope | Game detail pages only; shared primitives in `packages/ui` |
| TwelveLabs ideas adopted | All eight: light large display type, mono micro-labels, big-number stat strip, numbered cards, media mosaic, two-line tabs, inset framed sections, grayscale with one accent |
| Cast source | Wikidata (actors, characters, crew, TMDb person ids) + IGDB characters (portraits, characters with no actor) |
| Media layout | Moving hero made of gameplay clips + a media frame in About + a "Show all" drawer |
| Cast layout | The movie cast-and-crew arc; character portrait card with the actor's face as a corner badge |
| Data loading | Two new Redis-cached endpoints, loaded on the client after first paint |

## Facts this design rests on

- Steam `appdetails.movies` now ships **streaming only**: `hls_h264`, `dash_h264` and `dash_av1`, plus `thumbnail`, `name` and `highlight`. The `webm`/`mp4` fields are gone, so today's `resolveGameTrailerUrl` (`movies[0].webm.max`) always falls back to IGDB.
- Steam's "GIFs" are short `.webm` + `.mp4` loops embedded in `detailed_description` under `store_item_assets/steam/apps/{appid}/extras/`. Sample counts: Elden Ring 7, Cyberpunk 2077 6, some games 0.
- Wikidata voice coverage is uneven: Cyberpunk 2077 has 30 voice credits, The Witcher 3 has 3, Red Dead Redemption 2 has 0. Credits sit either on the game (`P161` cast member + `P453` character role) or on character items (`P1441` present in work + `P725` voice actor). Both shapes must be read.
- IGDB `characters` (with `mug_shot`) exists for many games without actor data.

## Data

### `GET /api/games/:id/media`

```ts
type GameMedia = {
  trailers: {
    id: string; name: string; thumbnailUrl: string; highlight: boolean;
    source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
  }[];
  clips: { mp4Url: string; webmUrl: string | null }[]; // from detailed_description extras
  screens: { thumbUrl: string; fullUrl: string }[];
};
```

- Source: Steam `appdetails` (no `filters`, or `filters=movies,screenshots,detailed_description`), keyed by `game.steamAppId`.
- Clips are parsed from `detailed_description`. Only URLs on Steam's `store_item_assets` / `steamstatic.com` hosts are accepted; each `.webm` and `.mp4` with the same base becomes one clip.
- For a game not on Steam, trailers fall back to IGDB `videos` (YouTube ids, rendered by the existing YouTube trailer path), with no clips and IGDB screenshots.
- `resolveGameTrailerUrl` is updated to read the new shape (first highlighted trailer → `hlsUrl`), and `isDirectGameTrailerUrl` learns HLS.

### `GET /api/games/:id/credits`

```ts
type GameCredits = {
  cast: {
    character: string;
    characterImageUrl: string | null; // IGDB mug_shot
    actor: { name: string; imageUrl: string | null; tmdbPersonId: number | null } | null;
  }[];
  crew: { role: "director" | "writer" | "composer" | "designer" | "producer"; name: string; imageUrl: string | null; tmdbPersonId: number | null }[];
};
```

- One Wikidata SPARQL query finds the game by Steam app id (`P1733`), or the IGDB slug (`P5794` stores IGDB's slug, not its numeric id) when there is no Steam id; the slug comes from the IGDB `characters` call, which also asks for the game's `slug`. It reads both credit shapes above, plus crew properties `P57` director, `P58` screenwriter, `P86` composer, `P287` designer and `P162` producer. Each person comes with `P4985` TMDb person id and `P18` image.
- IGDB `characters` for the game supplies portraits and characters with no actor. Characters are merged by case- and accent-insensitive name match, and duplicates are dropped.
- Order: characters with an actor first, in Wikidata order, then IGDB-only characters.
- An actor with `tmdbPersonId` links to `/people/[id]`; one without it doesn't link.
- Wikidata images are Commons file names, served via `Special:FilePath` with a width parameter. They redirect to `upload.wikimedia.org`, so they render with `unoptimized` (like Steam media) instead of going through the Next image optimizer.
- Wikidata requests send a generic Sense User-Agent with no personal data, matching the existing awards query in `game-detail-extras.ts`.

### Caching and failure

- Both endpoints use `cachedRead` with a 24h TTL, the same pattern as `fetchGameDetailExtras`. Media and credits have separate keys so they fail independently.
- A source outage **throws** rather than caching an empty result (same rule as extras), and the client hides the section.
- A source that returns nothing is a real empty result and is cached. The section hides.
- Nothing new is stored in Neon.

## UI primitives (`packages/ui`)

| Primitive | What it is |
|---|---|
| `MonoLabel` | Small uppercase Geist Mono label for eyebrows, captions and meta. The font loads via `next/font` from the `geist` package as `--font-mono`; Allo stays `font-sans`. |
| `DisplayHeading` | Allo at weight 300, about −2% letter spacing, for large sizes |
| `InsetFrame` | Large-radius surface inset from the page gutter. Alternates `bg-card` and `bg-background`; no border, ring or shadow. |
| `StatStrip` | 3–4 big figures (`DisplayHeading`) over `MonoLabel` captions, separated by gaps, not dividers |
| `NumberedCards` | Row of 01 / 02 / 03 cards on the inset surface |
| `SegmentLabelWithCount` | Two-line label (name + count) passed as a `SegmentedPillToolbar` option `label`. `label` is already a `ReactNode`, so the toolbar itself is unchanged. |

## Game detail page

1. **Hero:** muted gameplay clips cycle with the existing blurred crossfade and slow hold, replacing still screenshots.
   - It falls back to stills when there are no clips, under `prefers-reduced-motion`, under `useSoftwareGpuRendering`, or with `navigator.connection.saveData`.
   - Only the active clip loads (`preload="none"` on the others). It pauses while the tab is hidden.
2. **About tab**, top to bottom:
   1. `StatStrip`: time to beat · critic score · Sense score · Sense ratings (`community.ratingsCount`; the payload has no log count). A figure without data is left out, and the strip hides if fewer than two remain.
   2. Media `InsetFrame` (dark):
      - Two-line tabs: Trailers / Gameplay / Screens, each with its count. A tab with nothing in it is hidden.
      - One row of tiles, then "Show all N", which opens a `DetailVaulSheet` with the full mosaic.
      - Tiles play muted on hover only on `(hover: hover)` devices. Click opens a full-screen player.
      - Trailers play through `hls.js`, imported dynamically when the player opens; Safari uses native HLS.
   3. Cast & crew: the movie arc (`movie-cast-crew-arc`) fed with character cards. The portrait is the IGDB character or the Wikidata actor image. The actor's face is a small corner badge, and the name scrim shows "Character · Actor". The crew arc sits below.
   4. `NumberedCards` for game modes (replaces `GameModesSection` list styling).
   5. Existing sections unchanged in content: where to play, critics, awards, friends, series, related, system requirements.
3. **Removed:** the separate Stills section and the single Trailer block in About.
4. **Grayscale with one accent:** on game pages, the genre or palette accent applies only to the active tab, the primary action and the score. Other surfaces use neutral tokens.
5. Every visual heading uses `DisplayHeading`, and every eyebrow or meta line uses `MonoLabel`.

Media and credits load client-side after the shell paints, with fixed-height skeletons so nothing jumps.

## Security

- Media URLs and Wikidata image paths are validated against an allowlist (Steam CDN hosts, `commons.wikimedia.org`) before they reach the client. This is the same rule as the `getImageAsset` SSRF guard.
- The web app has no CSP today, so there is nothing to extend. Steam and Commons images render `unoptimized`, so `next.config.ts` is unchanged.

## Testing

- **Unit (server):**
  - Steam media mapper: HLS trailers, clip parsing from `detailed_description` (pairs, host allowlist, none)
  - Wikidata credit parser: both credit shapes, crew roles, TMDb ids
  - Merge with IGDB characters: accent-insensitive match, ordering, duplicates
  - The updated `resolveGameTrailerUrl`
- **Unit (web):** hero clip fallback rules (reduced motion, software GPU, Save-Data, no clips); stat strip hide rule.
- **Browser check:** Elden Ring, Cyberpunk 2077 (dense cast), Red Dead Redemption 2 (IGDB-only cast), and one non-Steam game (IGDB trailer fallback).

## Out of scope

- Applying the look to film, TV, person pages, `/home` or the lobbies
- Patron- or staff-submitted game credits
- A separate Media tab
- Storing media or credits in Neon
