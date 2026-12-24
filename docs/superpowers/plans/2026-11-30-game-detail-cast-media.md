# Game detail: cast, media and the TwelveLabs look — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Game detail pages show who plays whom, every Steam trailer and gameplay clip, and adopt the TwelveLabs-derived look (mono labels, light display type, inset frames, stat strip, numbered cards).

**Architecture:** Two new Elysia routes (`/api/games/:id/media`, `/api/games/:id/credits`) backed by pure mappers (Steam, Wikidata, IGDB) and cached 24h in Redis plus memory, the same pattern as `fetchGameDetailExtras`. The web page loads both after first paint through one client hook. New presentational primitives live in `packages/ui`, and game-only components live in `apps/web/src/components/games/`.

**Tech Stack:** Bun + Elysia (server), Next.js App Router + React 19 (web), `motion/react`, `hls.js` (new, dynamic import), `bun:test`.

**Spec:** `docs/superpowers/specs/2026-11-30-game-detail-cast-media-design.md`

**Conventions for every task**
- Tests run with `bun test <file>` from the repo root. Packages have no `test` script.
- Web type-check: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit`. `npx tsc` inside `apps/web` gives a false pass. Known baseline errors may exist; only errors in files you touched count.
- Lint/format: `bunx biome check --write <files>`.
- Commits: `main` carries unrelated uncommitted work. Before the first commit, create a branch (`git switch -c feat/game-cast-media`). Stage **only** the files listed in the task, and commit only after the human's **go**.
- Never select whole `game` rows. Select the columns you use.

---

## File map

**Server (`apps/server/src/lib/`)**
| File | Responsibility |
|---|---|
| `game-steam-media.ts` (new) | Pure: Steam `appdetails` → `GameMedia`; clip parsing from `detailed_description`; host allowlist |
| `game-igdb-media.ts` (new) | Pure: IGDB `videos`/`screenshots` → `GameMedia` (non-Steam fallback) |
| `game-wikidata-credits.ts` (new) | Pure: SPARQL query builder + bindings parser → Wikidata cast/crew |
| `game-credits-merge.ts` (new) | Pure: merge Wikidata cast with IGDB characters → `GameCredits` |
| `game-media-credits.ts` (new) | IO: loaders + fetchers with `cachedRead` for media and credits |
| `game-steam-map.ts` (modify) | `SteamAppDetailsPayload` new `movies` shape + `screenshots`/`detailed_description`; `resolveGameTrailerUrl` reads `hls_h264` |
| `routes/games.ts` (modify) | `GET /:id/media`, `GET /:id/credits` |

**UI primitives (`packages/ui/src/components/`)**: `mono-label.tsx`, `display-heading.tsx`, `inset-frame.tsx`, `stat-strip.tsx`, `numbered-cards.tsx`, `segment-label-with-count.tsx` (all new).

**Web (`apps/web/src/`)**
| File | Responsibility |
|---|---|
| `lib/game-media-credits-client.ts` (new) | Types mirroring server + `useGameMedia` / `useGameCredits` |
| `lib/game-hero-clips.ts` (new) | Pure: `shouldPlayHeroClips`, `readSaveData` |
| `lib/game-stat-strip.ts` (new) | Pure: `buildGameStats` |
| `lib/game-trailer-url.ts` (modify) | `isDirectGameTrailerUrl` accepts `.m3u8` |
| `components/games/game-media-player.tsx` (new) | Full-screen player (HLS via `hls.js`, YouTube iframe, clip, still) |
| `components/games/game-media-frame.tsx` (new) | Trailers / Gameplay / Screens frame + "Show all" sheet |
| `components/games/game-hero-clip-backdrop.tsx` (new) | Moving hero, falls back to `ListingDetailBackdrop` |
| `components/games/game-cast-arc.tsx` (new) | Arc of character cards with actor badge; crew arc |
| `components/games/game-info-extras.tsx` (modify) | `GameModesSection` → `NumberedCards` |
| `app/(app)/games/games-detail-view.tsx` (modify) | Wire everything, remove Stills/Trailer blocks |

---

### Task 1: Steam media mapper (server, pure)

**Files:**
- Create: `apps/server/src/lib/game-steam-media.ts`
- Test: `apps/server/src/lib/game-steam-media.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/server/src/lib/game-steam-media.test.ts
import { describe, expect, test } from "bun:test";
import { isSteamMediaUrl, mapSteamMedia, parseSteamClips } from "./game-steam-media";

const CLIP_BASE =
	"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/extras/6e68c7bb";

describe("isSteamMediaUrl", () => {
	test("accepts https steamstatic hosts only", () => {
		expect(isSteamMediaUrl(`${CLIP_BASE}.mp4`)).toBe(true);
		expect(isSteamMediaUrl("https://video.akamai.steamstatic.com/a.m3u8")).toBe(true);
		expect(isSteamMediaUrl("http://shared.akamai.steamstatic.com/a.mp4")).toBe(false);
		expect(isSteamMediaUrl("https://evil.example/steamstatic.com/a.mp4")).toBe(false);
		expect(isSteamMediaUrl("not a url")).toBe(false);
	});
});

describe("parseSteamClips", () => {
	test("pairs webm and mp4 by base and keeps order", () => {
		const html = `<img src="${CLIP_BASE}.webm?t=1"><video><source src="${CLIP_BASE}.mp4?t=1"></video>
			<img src="${CLIP_BASE}2.mp4?t=9">`;
		expect(parseSteamClips(html)).toEqual([
			{ mp4Url: `${CLIP_BASE}.mp4?t=1`, webmUrl: `${CLIP_BASE}.webm?t=1` },
			{ mp4Url: `${CLIP_BASE}2.mp4?t=9`, webmUrl: null },
		]);
	});

	test("drops webm-only clips (Safari cannot play them) and foreign hosts", () => {
		const html = `<img src="${CLIP_BASE}.webm"><img src="https://cdn.example.com/store_item_assets/steam/apps/1/extras/x.mp4">`;
		expect(parseSteamClips(html)).toEqual([]);
	});

	test("returns [] for empty or missing descriptions", () => {
		expect(parseSteamClips("")).toEqual([]);
		expect(parseSteamClips(undefined)).toEqual([]);
	});
});

describe("mapSteamMedia", () => {
	test("maps HLS trailers, clips and screenshots", () => {
		const media = mapSteamMedia({
			movies: [
				{
					id: 42,
					name: "Launch Trailer",
					thumbnail: "https://shared.akamai.steamstatic.com/m/42/movie.jpg",
					hls_h264: "https://video.akamai.steamstatic.com/t/42/hls_264_master.m3u8",
					highlight: true,
				},
				{ id: 43, name: "No stream", thumbnail: "https://shared.akamai.steamstatic.com/x.jpg" },
			],
			screenshots: [
				{
					path_thumbnail: "https://shared.akamai.steamstatic.com/s1.600x338.jpg",
					path_full: "https://shared.akamai.steamstatic.com/s1.1920x1080.jpg",
				},
			],
			detailed_description: `<img src="${CLIP_BASE}.mp4">`,
		});
		expect(media.trailers).toEqual([
			{
				id: "42",
				name: "Launch Trailer",
				thumbnailUrl: "https://shared.akamai.steamstatic.com/m/42/movie.jpg",
				highlight: true,
				source: { kind: "hls", url: "https://video.akamai.steamstatic.com/t/42/hls_264_master.m3u8" },
			},
		]);
		expect(media.clips).toEqual([{ mp4Url: `${CLIP_BASE}.mp4`, webmUrl: null }]);
		expect(media.screens).toEqual([
			{
				thumbUrl: "https://shared.akamai.steamstatic.com/s1.600x338.jpg",
				fullUrl: "https://shared.akamai.steamstatic.com/s1.1920x1080.jpg",
			},
		]);
	});

	test("empty payload maps to empty lists", () => {
		expect(mapSteamMedia({})).toEqual({ trailers: [], clips: [], screens: [] });
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-steam-media.test.ts`
Expected: FAIL — `Cannot find module './game-steam-media'`.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/game-steam-media.ts

/** Trailers, gameplay clips and screenshots for one game. Mirrored in web `game-media-credits-client.ts`. */
export type GameMediaTrailer = {
	id: string;
	name: string;
	thumbnailUrl: string;
	highlight: boolean;
	source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
};

export type GameMediaClip = { mp4Url: string; webmUrl: string | null };
export type GameMediaScreen = { thumbUrl: string; fullUrl: string };

export type GameMedia = {
	trailers: GameMediaTrailer[];
	clips: GameMediaClip[];
	screens: GameMediaScreen[];
};

/** The slice of Steam `appdetails` this mapper reads. */
export type SteamMediaPayload = {
	movies?: readonly {
		id?: number;
		name?: string | null;
		thumbnail?: string | null;
		hls_h264?: string | null;
		highlight?: boolean;
	}[];
	screenshots?: readonly { path_thumbnail?: string; path_full?: string }[];
	detailed_description?: string | null;
};

/** Only https URLs on Steam's CDN reach patrons — never echo arbitrary hosts. */
export function isSteamMediaUrl(raw: string | null | undefined): raw is string {
	if (!raw) return false;
	try {
		const url = new URL(raw);
		return url.protocol === "https:" && url.hostname.endsWith(".steamstatic.com");
	} catch {
		return false;
	}
}

const CLIP_URL_PATTERN =
	/https:\/\/[a-z0-9.-]+\.steamstatic\.com\/store_item_assets\/steam\/apps\/\d+\/extras\/[\w-]+\.(?:webm|mp4)(?:\?t=\d+)?/gi;

/** Steam "GIFs" are short webm/mp4 loops in the store description. Keeps clips that have an mp4. */
export function parseSteamClips(html: string | null | undefined): GameMediaClip[] {
	if (!html) return [];
	const byBase = new Map<string, { mp4?: string; webm?: string }>();
	for (const match of html.matchAll(CLIP_URL_PATTERN)) {
		const url = match[0];
		if (!isSteamMediaUrl(url)) continue;
		const base = url.replace(/\.(webm|mp4)(\?.*)?$/i, "");
		const entry = byBase.get(base) ?? {};
		if (/\.mp4(\?|$)/i.test(url)) entry.mp4 ??= url;
		else entry.webm ??= url;
		byBase.set(base, entry);
	}
	const clips: GameMediaClip[] = [];
	for (const entry of byBase.values()) {
		if (entry.mp4) clips.push({ mp4Url: entry.mp4, webmUrl: entry.webm ?? null });
	}
	return clips;
}

export function mapSteamMedia(payload: SteamMediaPayload): GameMedia {
	const trailers: GameMediaTrailer[] = [];
	for (const movie of payload.movies ?? []) {
		if (movie.id == null || !isSteamMediaUrl(movie.hls_h264)) continue;
		if (!isSteamMediaUrl(movie.thumbnail)) continue;
		trailers.push({
			id: String(movie.id),
			name: movie.name?.trim() || "Trailer",
			thumbnailUrl: movie.thumbnail,
			highlight: movie.highlight === true,
			source: { kind: "hls", url: movie.hls_h264 },
		});
	}
	const screens: GameMediaScreen[] = [];
	for (const shot of payload.screenshots ?? []) {
		if (isSteamMediaUrl(shot.path_thumbnail) && isSteamMediaUrl(shot.path_full)) {
			screens.push({ thumbUrl: shot.path_thumbnail, fullUrl: shot.path_full });
		}
	}
	return { trailers, clips: parseSteamClips(payload.detailed_description), screens };
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/server/src/lib/game-steam-media.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit (after the human's go)**

```bash
git add apps/server/src/lib/game-steam-media.ts apps/server/src/lib/game-steam-media.test.ts
git commit -m "feat(games): map Steam trailers, clips and screenshots"
```

---

### Task 2: Trailer URL reads the new Steam shape

**Files:**
- Modify: `apps/server/src/lib/game-steam-map.ts` (the `SteamAppDetailsPayload` type and `resolveGameTrailerUrl`)
- Modify: `apps/server/src/lib/game-steam-map.test.ts` (the `describe("resolveGameTrailerUrl")` block)
- Modify: `apps/web/src/lib/game-trailer-url.ts`, `apps/web/src/lib/game-trailer-url.test.ts`

- [ ] **Step 1: Replace the server test block**

Replace the whole `describe("resolveGameTrailerUrl", …)` block in `game-steam-map.test.ts` with:

```ts
describe("resolveGameTrailerUrl", () => {
	test("prefers the highlighted Steam HLS trailer", () => {
		expect(
			resolveGameTrailerUrl(
				{
					movies: [
						{ hls_h264: "https://video.akamai.steamstatic.com/a/hls_264_master.m3u8" },
						{
							hls_h264: "https://video.akamai.steamstatic.com/b/hls_264_master.m3u8",
							highlight: true,
						},
					],
				},
				"igdb-video-9",
			),
		).toBe("https://video.akamai.steamstatic.com/b/hls_264_master.m3u8");
	});

	test("uses the first HLS trailer when none is highlighted", () => {
		expect(
			resolveGameTrailerUrl(
				{ movies: [{ hls_h264: "https://video.akamai.steamstatic.com/a/hls_264_master.m3u8" }] },
				null,
			),
		).toBe("https://video.akamai.steamstatic.com/a/hls_264_master.m3u8");
	});

	test("falls back to the IGDB video id when Steam has no usable movie", () => {
		expect(resolveGameTrailerUrl({}, "igdb-video-9")).toBe("igdb-video-9");
		expect(
			resolveGameTrailerUrl({ movies: [{ hls_h264: "http://bad.example/x.m3u8" }] }, "igdb-video-9"),
		).toBe("igdb-video-9");
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-steam-map.test.ts`
Expected: FAIL — the HLS cases return `igdb-video-9`.

- [ ] **Step 3: Implement**

In `game-steam-map.ts`, add the import at the top:

```ts
import { isSteamMediaUrl } from "./game-steam-media";
```

Replace the `movies` field of `SteamAppDetailsPayload` with the three fields below. Task 6's fetcher reads `screenshots` and `detailed_description` from the same `fetchSteamAppDetails` payload.

```ts
	movies?: readonly {
		id?: number;
		name?: string | null;
		thumbnail?: string | null;
		/** Steam dropped webm/mp4 trailers; HLS + DASH only. */
		hls_h264?: string | null;
		highlight?: boolean;
	}[];
	screenshots?: readonly { path_thumbnail?: string; path_full?: string }[];
	detailed_description?: string | null;
```

Replace `resolveGameTrailerUrl`:

```ts
export function resolveGameTrailerUrl(
	steamPayload: Pick<SteamAppDetailsPayload, "movies">,
	igdbVideoId: string | null,
): string | null {
	const usable = (steamPayload.movies ?? []).filter((movie) =>
		isSteamMediaUrl(movie.hls_h264),
	);
	const pick = usable.find((movie) => movie.highlight) ?? usable[0];
	return pick?.hls_h264 ?? igdbVideoId;
}
```

In `apps/web/src/lib/game-trailer-url.ts`, change the last `return` inside `isDirectGameTrailerUrl`'s `try`:

```ts
		return (
			pathname.endsWith(".webm") ||
			pathname.endsWith(".mp4") ||
			pathname.endsWith(".m3u8")
		);
```

Add this case to `apps/web/src/lib/game-trailer-url.test.ts`, inside the existing `isDirectGameTrailerUrl` describe block:

```ts
	test("accepts Steam HLS playlists", () => {
		expect(
			isDirectGameTrailerUrl("https://video.akamai.steamstatic.com/a/hls_264_master.m3u8?t=1"),
		).toBe(true);
	});
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `bun test apps/server/src/lib/game-steam-map.test.ts apps/web/src/lib/game-trailer-url.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (after go)**

```bash
git add apps/server/src/lib/game-steam-map.ts apps/server/src/lib/game-steam-map.test.ts apps/web/src/lib/game-trailer-url.ts apps/web/src/lib/game-trailer-url.test.ts
git commit -m "fix(games): read Steam HLS trailers now that webm is gone"
```

---

### Task 3: IGDB media fallback (server, pure)

**Files:**
- Create: `apps/server/src/lib/game-igdb-media.ts`
- Test: `apps/server/src/lib/game-igdb-media.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/server/src/lib/game-igdb-media.test.ts
import { describe, expect, test } from "bun:test";
import { IGDB_MEDIA_FIELDS, mapIgdbMedia } from "./game-igdb-media";

describe("mapIgdbMedia", () => {
	test("maps YouTube videos and screenshots", () => {
		expect(
			mapIgdbMedia({
				videos: [
					{ id: 7, name: "Reveal", video_id: "dQw4w9WgXcQ" },
					{ id: 8, video_id: "bad id!" },
				],
				screenshots: [{ image_id: "sc5abc" }],
			}),
		).toEqual({
			trailers: [
				{
					id: "igdb-7",
					name: "Reveal",
					thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
					highlight: true,
					source: { kind: "youtube", videoId: "dQw4w9WgXcQ" },
				},
			],
			clips: [],
			screens: [
				{
					thumbUrl: "https://images.igdb.com/igdb/image/upload/t_screenshot_med/sc5abc.jpg",
					fullUrl: "https://images.igdb.com/igdb/image/upload/t_1080p/sc5abc.jpg",
				},
			],
		});
	});

	test("asks IGDB for the fields it maps", () => {
		expect(IGDB_MEDIA_FIELDS).toBe("videos.name,videos.video_id,screenshots.image_id");
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-igdb-media.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/game-igdb-media.ts
import type { GameMedia, GameMediaTrailer } from "./game-steam-media";

export const IGDB_MEDIA_FIELDS = "videos.name,videos.video_id,screenshots.image_id";

export type IgdbMediaPayload = {
	videos?: readonly { id?: number; name?: string | null; video_id?: string | null }[];
	screenshots?: readonly { image_id?: string | null }[];
};

const YOUTUBE_ID = /^[\w-]{6,20}$/;
const IGDB_IMAGE_ID = /^[a-z0-9]+$/i;

/** Games not on Steam: YouTube trailers + IGDB screenshots, no clips. */
export function mapIgdbMedia(payload: IgdbMediaPayload): GameMedia {
	const trailers: GameMediaTrailer[] = [];
	for (const video of payload.videos ?? []) {
		const videoId = video.video_id?.trim();
		if (video.id == null || !videoId || !YOUTUBE_ID.test(videoId)) continue;
		trailers.push({
			id: `igdb-${video.id}`,
			name: video.name?.trim() || "Trailer",
			thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
			highlight: trailers.length === 0,
			source: { kind: "youtube", videoId },
		});
	}
	const screens = (payload.screenshots ?? [])
		.map((shot) => shot.image_id?.trim())
		.filter((id): id is string => !!id && IGDB_IMAGE_ID.test(id))
		.map((id) => ({
			thumbUrl: `https://images.igdb.com/igdb/image/upload/t_screenshot_med/${id}.jpg`,
			fullUrl: `https://images.igdb.com/igdb/image/upload/t_1080p/${id}.jpg`,
		}));
	return { trailers, clips: [], screens };
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/server/src/lib/game-igdb-media.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (after go)**

```bash
git add apps/server/src/lib/game-igdb-media.ts apps/server/src/lib/game-igdb-media.test.ts
git commit -m "feat(games): IGDB trailer and screenshot fallback for non-Steam games"
```

---

### Task 4: Wikidata credits query and parser (server, pure)

**Files:**
- Create: `apps/server/src/lib/game-wikidata-credits.ts`
- Test: `apps/server/src/lib/game-wikidata-credits.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/server/src/lib/game-wikidata-credits.test.ts
import { describe, expect, test } from "bun:test";
import {
	commonsImageUrl,
	parseWikidataCredits,
	wikidataCreditsQuery,
} from "./game-wikidata-credits";

const b = (fields: Record<string, string>) =>
	Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { value: v }]));

describe("wikidataCreditsQuery", () => {
	test("matches by Steam id, then IGDB slug; rejects unsafe slugs", () => {
		expect(wikidataCreditsQuery({ steamAppId: 1091500, igdbSlug: null })).toContain(
			'wdt:P1733 "1091500"',
		);
		expect(wikidataCreditsQuery({ steamAppId: null, igdbSlug: "halo-infinite" })).toContain(
			'wdt:P5794 "halo-infinite"',
		);
		expect(wikidataCreditsQuery({ steamAppId: null, igdbSlug: 'x" }' })).toBeNull();
		expect(wikidataCreditsQuery({ steamAppId: null, igdbSlug: null })).toBeNull();
	});

	test("reads both credit shapes and the crew properties", () => {
		const q = wikidataCreditsQuery({ steamAppId: 1, igdbSlug: null }) ?? "";
		for (const token of ["P161", "P453", "P1441", "P725", "P57", "P58", "P86", "P287", "P162", "P4985", "P18"]) {
			expect(q).toContain(token);
		}
	});
});

describe("commonsImageUrl", () => {
	test("rewrites Special:FilePath to https with a width; rejects other hosts", () => {
		expect(
			commonsImageUrl("http://commons.wikimedia.org/wiki/Special:FilePath/Keanu%20Reeves.jpg"),
		).toBe("https://commons.wikimedia.org/wiki/Special:FilePath/Keanu%20Reeves.jpg?width=400");
		expect(commonsImageUrl("https://evil.example/x.jpg")).toBeNull();
		expect(commonsImageUrl(undefined)).toBeNull();
	});
});

describe("parseWikidataCredits", () => {
	test("maps cast with characters, crew roles and TMDb ids; dedupes", () => {
		const json = {
			results: {
				bindings: [
					b({
						kind: "cast",
						personLabel: "Keanu Reeves",
						charLabel: "Johnny Silverhand",
						tmdb: "6384",
						img: "http://commons.wikimedia.org/wiki/Special:FilePath/K.jpg",
					}),
					b({ kind: "cast", personLabel: "Keanu Reeves", charLabel: "Johnny Silverhand", tmdb: "6384" }),
					b({ kind: "cast", personLabel: "Cherami Leigh", charLabel: "V" }),
					b({ kind: "cast", personLabel: "Unnamed Role Actor" }),
					b({ kind: "cast", personLabel: "Q99999", charLabel: "Ghost" }),
					b({ kind: "crew", role: "director", personLabel: "Adam Badowski" }),
					b({ kind: "crew", role: "composer", personLabel: "Marcin Przybyłowicz", tmdb: "notanumber" }),
					b({ kind: "crew", role: "janitor", personLabel: "Nope" }),
				],
			},
		};
		expect(parseWikidataCredits(json)).toEqual({
			cast: [
				{
					character: "Johnny Silverhand",
					actor: {
						name: "Keanu Reeves",
						imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/K.jpg?width=400",
						tmdbPersonId: 6384,
					},
				},
				{ character: "V", actor: { name: "Cherami Leigh", imageUrl: null, tmdbPersonId: null } },
			],
			crew: [
				{ role: "director", name: "Adam Badowski", imageUrl: null, tmdbPersonId: null },
				{ role: "composer", name: "Marcin Przybyłowicz", imageUrl: null, tmdbPersonId: null },
			],
		});
	});

	test("returns null for a malformed response (outage), empty lists for no rows", () => {
		expect(parseWikidataCredits(null)).toBeNull();
		expect(parseWikidataCredits({ results: { bindings: [] } })).toEqual({ cast: [], crew: [] });
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-wikidata-credits.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/game-wikidata-credits.ts

export type GameCrewRole = "director" | "writer" | "composer" | "designer" | "producer";
export type GameCreditPerson = { name: string; imageUrl: string | null; tmdbPersonId: number | null };
export type WikidataCastEntry = { character: string; actor: GameCreditPerson };
export type GameCrewEntry = { role: GameCrewRole } & GameCreditPerson;
export type WikidataCredits = { cast: WikidataCastEntry[]; crew: GameCrewEntry[] };

const CREW_PROPERTIES: readonly [string, GameCrewRole][] = [
	["P57", "director"],
	["P58", "writer"],
	["P86", "composer"],
	["P287", "designer"],
	["P162", "producer"],
];
const CREW_ROLES = new Set<string>(CREW_PROPERTIES.map(([, role]) => role));
const SAFE_SLUG = /^[a-z0-9-]+$/;
const UNLABELLED = /^Q\d+$/;

/** One query: cast on the game (P161 + P453), voice actors on character items (P1441 + P725), and crew. */
export function wikidataCreditsQuery(input: {
	steamAppId: number | null;
	igdbSlug: string | null;
}): string | null {
	let match: string | null = null;
	if (input.steamAppId != null && Number.isInteger(input.steamAppId)) {
		match = `?g wdt:P1733 "${input.steamAppId}" .`;
	} else if (input.igdbSlug && SAFE_SLUG.test(input.igdbSlug)) {
		match = `?g wdt:P5794 "${input.igdbSlug}" .`;
	}
	if (!match) return null;
	const crew = CREW_PROPERTIES.map(
		([prop, role]) =>
			`{ ?g wdt:${prop} ?person . BIND("crew" AS ?kind) BIND("${role}" AS ?role) }`,
	).join(" UNION ");
	return `SELECT ?kind ?role ?personLabel ?charLabel ?tmdb ?img WHERE {
  ${match}
  { ?g p:P161 ?st . ?st ps:P161 ?person . OPTIONAL { ?st pq:P453 ?char } BIND("cast" AS ?kind) }
  UNION { ?char wdt:P1441 ?g ; wdt:P725 ?person . BIND("cast" AS ?kind) }
  UNION ${crew}
  OPTIONAL { ?person wdt:P4985 ?tmdb }
  OPTIONAL { ?person wdt:P18 ?img }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 300`;
}

/** Commons `Special:FilePath` only, upgraded to https with a portrait width. */
export function commonsImageUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.hostname !== "commons.wikimedia.org") return null;
		if (!url.pathname.startsWith("/wiki/Special:FilePath/")) return null;
		url.protocol = "https:";
		url.search = "?width=400";
		return url.toString();
	} catch {
		return null;
	}
}

type Binding = Record<string, { value?: string } | undefined>;

function label(binding: Binding, key: string): string | null {
	const value = binding[key]?.value?.trim();
	return value && !UNLABELLED.test(value) ? value : null;
}

function person(binding: Binding, name: string): GameCreditPerson {
	const tmdb = Number.parseInt(binding.tmdb?.value ?? "", 10);
	return {
		name,
		imageUrl: commonsImageUrl(binding.img?.value),
		tmdbPersonId: Number.isInteger(tmdb) && tmdb > 0 ? tmdb : null,
	};
}

/** `null` means the response was unusable (do not cache); empty lists mean Wikidata has nothing. */
export function parseWikidataCredits(json: unknown): WikidataCredits | null {
	const bindings = (json as { results?: { bindings?: unknown } } | null)?.results?.bindings;
	if (!Array.isArray(bindings)) return null;
	const cast = new Map<string, WikidataCastEntry>();
	const crew = new Map<string, GameCrewEntry>();
	for (const binding of bindings as Binding[]) {
		const name = label(binding, "personLabel");
		if (!name) continue;
		if (binding.kind?.value === "cast") {
			const character = label(binding, "charLabel");
			if (!character) continue;
			const key = `${character}|${name}`;
			const existing = cast.get(key);
			if (!existing || (!existing.actor.imageUrl && binding.img?.value)) {
				cast.set(key, { character, actor: person(binding, name) });
			}
		} else if (binding.kind?.value === "crew") {
			const role = binding.role?.value ?? "";
			if (!CREW_ROLES.has(role)) continue;
			const key = `${role}|${name}`;
			if (!crew.has(key)) {
				crew.set(key, { role: role as GameCrewRole, ...person(binding, name) });
			}
		}
	}
	return { cast: [...cast.values()], crew: [...crew.values()] };
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/server/src/lib/game-wikidata-credits.test.ts`
Expected: PASS.

- [ ] **Step 5: Live sanity check (optional, read-only)**

Run: `bun -e 'import {wikidataCreditsQuery,parseWikidataCredits} from "./apps/server/src/lib/game-wikidata-credits"; const u=new URL("https://query.wikidata.org/sparql"); u.searchParams.set("query", wikidataCreditsQuery({steamAppId:1091500,igdbSlug:null})!); u.searchParams.set("format","json"); const r=await fetch(u,{headers:{"User-Agent":"Sense/1.0 (game detail credits)",Accept:"application/sparql-results+json"}}); console.log(parseWikidataCredits(await r.json())?.cast.length)'`
Expected: a number above 10 (Cyberpunk 2077).

- [ ] **Step 6: Commit (after go)**

```bash
git add apps/server/src/lib/game-wikidata-credits.ts apps/server/src/lib/game-wikidata-credits.test.ts
git commit -m "feat(games): Wikidata cast, character and crew credits parser"
```

---

### Task 5: Merge Wikidata cast with IGDB characters (server, pure)

**Files:**
- Create: `apps/server/src/lib/game-credits-merge.ts`
- Test: `apps/server/src/lib/game-credits-merge.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/server/src/lib/game-credits-merge.test.ts
import { describe, expect, test } from "bun:test";
import { IGDB_CHARACTER_FIELDS, mapIgdbCharacters, mergeGameCredits } from "./game-credits-merge";

describe("mapIgdbCharacters", () => {
	test("maps names and mug shots; skips nameless rows", () => {
		expect(
			mapIgdbCharacters([
				{ name: "Judy Álvarez", mug_shot: { image_id: "abc123" } },
				{ name: "Panam" },
				{ name: "  " },
			]),
		).toEqual([
			{ name: "Judy Álvarez", imageUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/abc123.jpg" },
			{ name: "Panam", imageUrl: null },
		]);
		expect(IGDB_CHARACTER_FIELDS).toBe("name,mug_shot.image_id");
	});
});

describe("mergeGameCredits", () => {
	test("attaches IGDB portraits by accent-insensitive name, actors first, IGDB-only after", () => {
		const credits = mergeGameCredits(
			{
				cast: [
					{ character: "Judy Alvarez", actor: { name: "Carla Tassara", imageUrl: null, tmdbPersonId: null } },
				],
				crew: [{ role: "director", name: "Adam Badowski", imageUrl: null, tmdbPersonId: null }],
			},
			[
				{ name: "Panam", imageUrl: "https://images.igdb.com/p.jpg" },
				{ name: "Judy Álvarez", imageUrl: "https://images.igdb.com/j.jpg" },
			],
		);
		expect(credits).toEqual({
			cast: [
				{
					character: "Judy Alvarez",
					characterImageUrl: "https://images.igdb.com/j.jpg",
					actor: { name: "Carla Tassara", imageUrl: null, tmdbPersonId: null },
				},
				{ character: "Panam", characterImageUrl: "https://images.igdb.com/p.jpg", actor: null },
			],
			crew: [{ role: "director", name: "Adam Badowski", imageUrl: null, tmdbPersonId: null }],
		});
	});

	test("works with no Wikidata match at all", () => {
		expect(
			mergeGameCredits({ cast: [], crew: [] }, [{ name: "Arthur Morgan", imageUrl: null }]),
		).toEqual({
			cast: [{ character: "Arthur Morgan", characterImageUrl: null, actor: null }],
			crew: [],
		});
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-credits-merge.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/game-credits-merge.ts
import type { GameCreditPerson, GameCrewEntry, WikidataCredits } from "./game-wikidata-credits";

export const IGDB_CHARACTER_FIELDS = "name,mug_shot.image_id";

export type IgdbCharacterRow = { name?: string | null; mug_shot?: { image_id?: string | null } | null };
export type IgdbCharacter = { name: string; imageUrl: string | null };

/** Mirrored in web `game-media-credits-client.ts`. */
export type GameCastEntry = {
	character: string;
	characterImageUrl: string | null;
	actor: GameCreditPerson | null;
};
export type GameCredits = { cast: GameCastEntry[]; crew: GameCrewEntry[] };

const IGDB_IMAGE_ID = /^[a-z0-9]+$/i;

export function mapIgdbCharacters(rows: readonly IgdbCharacterRow[]): IgdbCharacter[] {
	const out: IgdbCharacter[] = [];
	for (const row of rows) {
		const name = row.name?.trim();
		if (!name) continue;
		const imageId = row.mug_shot?.image_id?.trim();
		out.push({
			name,
			imageUrl:
				imageId && IGDB_IMAGE_ID.test(imageId)
					? `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`
					: null,
		});
	}
	return out;
}

function nameKey(name: string): string {
	return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Wikidata order first (they have actors), then IGDB characters Wikidata did not mention. */
export function mergeGameCredits(wikidata: WikidataCredits, igdb: IgdbCharacter[]): GameCredits {
	const igdbByKey = new Map(igdb.map((entry) => [nameKey(entry.name), entry]));
	const used = new Set<string>();
	const cast: GameCastEntry[] = wikidata.cast.map((entry) => {
		const key = nameKey(entry.character);
		used.add(key);
		return {
			character: entry.character,
			characterImageUrl: igdbByKey.get(key)?.imageUrl ?? null,
			actor: entry.actor,
		};
	});
	for (const entry of igdb) {
		const key = nameKey(entry.name);
		if (used.has(key)) continue;
		used.add(key);
		cast.push({ character: entry.name, characterImageUrl: entry.imageUrl, actor: null });
	}
	return { cast, crew: wikidata.crew };
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/server/src/lib/game-credits-merge.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (after go)**

```bash
git add apps/server/src/lib/game-credits-merge.ts apps/server/src/lib/game-credits-merge.test.ts
git commit -m "feat(games): merge Wikidata cast with IGDB characters"
```

---

### Task 6: Cached fetchers + routes (server, IO)

**Files:**
- Create: `apps/server/src/lib/game-media-credits.ts`
- Test: `apps/server/src/lib/game-media-credits.test.ts`
- Modify: `apps/server/src/routes/games.ts` (two `.get` routes right after the `/:id/extras` route, ~line 1685; one import)

- [ ] **Step 1: Write the failing test (loaders only — the cache layer is shared code)**

```ts
// apps/server/src/lib/game-media-credits.test.ts
import { describe, expect, test } from "bun:test";
import { loadGameCredits, loadGameMedia } from "./game-media-credits";

describe("loadGameMedia", () => {
	test("Steam games map appdetails", async () => {
		const media = await loadGameMedia({
			igdbId: 1,
			steamAppId: 10,
			igdb: async () => null,
			steamDetails: async () => ({
				screenshots: [
					{ path_thumbnail: "https://a.steamstatic.com/t.jpg", path_full: "https://a.steamstatic.com/f.jpg" },
				],
			}),
		});
		expect(media.screens).toHaveLength(1);
	});

	test("throws on a Steam outage so the miss is not cached", async () => {
		await expect(
			loadGameMedia({ igdbId: 1, steamAppId: 10, igdb: async () => null, steamDetails: async () => null }),
		).rejects.toThrow();
	});

	test("non-Steam games use IGDB", async () => {
		const media = await loadGameMedia({
			igdbId: 1,
			steamAppId: null,
			igdb: async () => [{ videos: [{ id: 1, video_id: "dQw4w9WgXcQ" }] }],
			steamDetails: async () => null,
		});
		expect(media.trailers[0]?.source).toEqual({ kind: "youtube", videoId: "dQw4w9WgXcQ" });
	});
});

describe("loadGameCredits", () => {
	test("merges Wikidata and IGDB", async () => {
		const credits = await loadGameCredits({
			igdbId: 1,
			steamAppId: 10,
			igdb: async (path) => (path === "characters" ? [{ name: "V" }] : [{ slug: "cyberpunk-2077" }]),
			wikidata: async () => ({ results: { bindings: [] } }),
		});
		expect(credits.cast).toEqual([{ character: "V", characterImageUrl: null, actor: null }]);
	});

	test("throws when Wikidata is down", async () => {
		await expect(
			loadGameCredits({ igdbId: 1, steamAppId: 10, igdb: async () => [], wikidata: async () => null }),
		).rejects.toThrow();
	});

	test("throws when IGDB characters are down", async () => {
		await expect(
			loadGameCredits({
				igdbId: 1,
				steamAppId: 10,
				igdb: async () => null,
				wikidata: async () => ({ results: { bindings: [] } }),
			}),
		).rejects.toThrow();
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/server/src/lib/game-media-credits.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/server/src/lib/game-media-credits.ts
import { BoundedTtlCache } from "./bounded-ttl-cache";
import {
	type GameCredits,
	IGDB_CHARACTER_FIELDS,
	type IgdbCharacterRow,
	mapIgdbCharacters,
	mergeGameCredits,
} from "./game-credits-merge";
import type { IgdbPost } from "./game-detail-extras";
import { IGDB_MEDIA_FIELDS, type IgdbMediaPayload, mapIgdbMedia } from "./game-igdb-media";
import { fetchSteamAppDetails } from "./game-steam-fetch";
import { type GameMedia, mapSteamMedia, type SteamMediaPayload } from "./game-steam-media";
import { parseWikidataCredits, wikidataCreditsQuery } from "./game-wikidata-credits";
import { cachedRead, cacheRedis } from "./redis-cache";

const TTL_SEC = 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 8000;
const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
/** Generic agent — no patron data leaves the server. */
const WIKIDATA_USER_AGENT = "Sense/1.0 (game detail credits)";

type SteamDetails = (steamAppId: number) => Promise<SteamMediaPayload | null>;
type WikidataGet = (query: string) => Promise<unknown | null>;

export async function loadGameMedia(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
	steamDetails: SteamDetails;
}): Promise<GameMedia> {
	if (input.steamAppId != null) {
		const details = await input.steamDetails(input.steamAppId);
		if (!details) throw new Error(`Steam media for app ${input.steamAppId} unavailable`);
		return mapSteamMedia(details);
	}
	const rows = (await input.igdb(
		"games",
		`fields ${IGDB_MEDIA_FIELDS}; where id = ${input.igdbId};`,
	)) as IgdbMediaPayload[] | null;
	if (rows == null) throw new Error(`IGDB media for game ${input.igdbId} unavailable`);
	return mapIgdbMedia(rows[0] ?? {});
}

export async function loadGameCredits(input: {
	igdbId: number;
	steamAppId: number | null;
	igdb: IgdbPost;
	wikidata: WikidataGet;
}): Promise<GameCredits> {
	const [characterRows, slugRows] = await Promise.all([
		input.igdb(
			"characters",
			`fields ${IGDB_CHARACTER_FIELDS}; where games = (${input.igdbId}); limit 60;`,
		),
		// The slug is only needed to find the game on Wikidata without a Steam id.
		input.steamAppId == null
			? input.igdb("games", `fields slug; where id = ${input.igdbId};`)
			: Promise.resolve([]),
	]);
	if (characterRows == null || slugRows == null) {
		throw new Error(`IGDB characters for game ${input.igdbId} unavailable`);
	}
	const slug = (slugRows as { slug?: string }[])[0]?.slug ?? null;
	const query = wikidataCreditsQuery({ steamAppId: input.steamAppId, igdbSlug: slug });
	const wikidata = query ? parseWikidataCredits(await input.wikidata(query)) : { cast: [], crew: [] };
	if (!wikidata) throw new Error(`Wikidata credits for game ${input.igdbId} unavailable`);
	return mergeGameCredits(wikidata, mapIgdbCharacters(characterRows as IgdbCharacterRow[]));
}

async function getWikidata(query: string): Promise<unknown | null> {
	try {
		const url = new URL(WIKIDATA_SPARQL);
		url.searchParams.set("query", query);
		url.searchParams.set("format", "json");
		const res = await fetch(url, {
			headers: { Accept: "application/sparql-results+json", "User-Agent": WIKIDATA_USER_AGENT },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

const mediaMemory = new BoundedTtlCache<GameMedia>(TTL_SEC * 1000, 500);
const creditsMemory = new BoundedTtlCache<GameCredits>(TTL_SEC * 1000, 500);

async function cached<T>(
	memory: BoundedTtlCache<T>,
	key: string,
	label: string,
	loader: () => Promise<T>,
): Promise<T | null> {
	const hit = memory.get(key);
	if (hit) return hit;
	try {
		const value = await cachedRead(await cacheRedis(), key, TTL_SEC, loader);
		memory.set(key, value);
		return value;
	} catch (error) {
		console.error(`[games] ${label}`, error);
		return null;
	}
}

type FetchInput = { igdbId: number; steamAppId: number | null; igdb: IgdbPost };

/** Day-cached; `null` on an outage (the route answers 503, the page hides the section). */
export function fetchGameMedia(input: FetchInput): Promise<GameMedia | null> {
	return cached(
		mediaMemory,
		`sense:game-media:v1:${input.igdbId}:${input.steamAppId ?? ""}`,
		`media ${input.igdbId}`,
		() => loadGameMedia({ ...input, steamDetails: (appId) => fetchSteamAppDetails(appId, "us") }),
	);
}

export function fetchGameCredits(input: FetchInput): Promise<GameCredits | null> {
	return cached(
		creditsMemory,
		`sense:game-credits:v1:${input.igdbId}:${input.steamAppId ?? ""}`,
		`credits ${input.igdbId}`,
		() => loadGameCredits({ ...input, wikidata: getWikidata }),
	);
}
```

- [ ] **Step 4: Add the routes**

In `apps/server/src/routes/games.ts`, add next to the `fetchGameDetailExtras` import:

```ts
import { fetchGameCredits, fetchGameMedia } from "../lib/game-media-credits";
```

Insert right after the `/:id/extras` `.get(...)` block:

```ts
	/** Trailers, gameplay clips and screenshots — cached a day, loaded after paint. */
	.get(
		"/:id/media",
		async ({ params, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!row) return status(404, "Not found");
			const media = await fetchGameMedia({ igdbId, steamAppId: row.steamAppId, igdb: postIgdb });
			if (!media) return status(503, "Game media is unavailable right now");
			return media;
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** Cast (who plays whom) and crew — Wikidata + IGDB characters, cached a day. */
	.get(
		"/:id/credits",
		async ({ params, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!row) return status(404, "Not found");
			const credits = await fetchGameCredits({ igdbId, steamAppId: row.steamAppId, igdb: postIgdb });
			if (!credits) return status(503, "Game credits are unavailable right now");
			return credits;
		},
		{ params: t.Object({ id: t.String() }) },
	)
```

- [ ] **Step 5: Run the tests and a live check**

Run: `bun test apps/server/src/lib/game-media-credits.test.ts apps/server/src/lib/game-steam-map.test.ts`
Expected: PASS.

With `bun dev` running (API on `:3000`), look up two IGDB ids from the local catalogue rather than guessing them: `curl -s "localhost:3000/api/games/search?q=cyberpunk%202077" | head -c 300` (use whatever search route `/games` uses; `grep -n '"/search' apps/server/src/routes/games.ts` shows it). Then:
`curl -s localhost:3000/api/games/<cyberpunk-id>/credits | head -c 400`. Expected: `cast` contains `"Johnny Silverhand"` with actor `"Keanu Reeves"`.
`curl -s localhost:3000/api/games/<elden-ring-id>/media | head -c 300`. Expected: `trailers` with `"kind":"hls"` and a non-empty `clips` list.

- [ ] **Step 6: Commit (after go)**

```bash
git add apps/server/src/lib/game-media-credits.ts apps/server/src/lib/game-media-credits.test.ts apps/server/src/routes/games.ts
git commit -m "feat(games): cached media and credits endpoints"
```

---

### Task 7: UI primitives (`packages/ui`)

**Files (all new):** `packages/ui/src/components/mono-label.tsx`, `display-heading.tsx`, `inset-frame.tsx`, `stat-strip.tsx`, `numbered-cards.tsx`, `segment-label-with-count.tsx`

These are presentational only and have no logic worth unit-testing. The stat logic is tested in Task 9. Rule: neutral tokens only (`text-foreground`, `text-muted-foreground`, `bg-card`, `bg-background`). No borders, rings or shadows. The one accent appears only where a caller asks for it (`StatStrip` `accent`).

`font-mono` already resolves to Geist Mono: the root layout loads `Geist_Mono` as `--font-geist-mono`, and `globals.css` maps `--font-mono` to it. No font work is needed.

- [ ] **Step 1: Write the components**

```tsx
// packages/ui/src/components/mono-label.tsx
import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** TwelveLabs-style eyebrow/caption: Geist Mono, uppercase, tracked. */
export function MonoLabel({ className, ...props }: ComponentProps<"span">) {
	return (
		<span
			className={cn(
				"font-mono text-[11px] text-muted-foreground uppercase leading-none tracking-[0.08em]",
				className,
			)}
			{...props}
		/>
	);
}
```

```tsx
// packages/ui/src/components/display-heading.tsx
import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** Allo, light weight, tight tracking — large editorial headings. */
export function DisplayHeading({
	as: Tag = "h2",
	className,
	...props
}: ComponentProps<"h2"> & { as?: "h1" | "h2" | "h3" }) {
	return (
		<Tag
			className={cn(
				"text-balance font-light font-sans text-foreground leading-[1.04] tracking-[-0.02em]",
				className,
			)}
			{...props}
		/>
	);
}
```

```tsx
// packages/ui/src/components/inset-frame.tsx
import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** Large rounded band set in from the page gutter. `tone` alternates surfaces; never a border. */
export function InsetFrame({
	tone = "background",
	className,
	...props
}: ComponentProps<"section"> & { tone?: "background" | "card" }) {
	return (
		<section
			className={cn(
				"rounded-[1.75rem] p-5 sm:rounded-[2rem] sm:p-8",
				tone === "background" ? "bg-background" : "bg-card",
				className,
			)}
			{...props}
		/>
	);
}
```

```tsx
// packages/ui/src/components/stat-strip.tsx
import { DisplayHeading } from "@still/ui/components/display-heading";
import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";

export type StatStripItem = { key: string; value: string; caption: string; accent?: boolean };

/** Big figures over mono captions; gaps instead of dividers. */
export function StatStrip({ items, className }: { items: StatStripItem[]; className?: string }) {
	if (items.length === 0) return null;
	return (
		<dl className={cn("grid grid-cols-2 gap-8 sm:grid-cols-4", className)}>
			{items.map((item) => (
				<div key={item.key} className="flex flex-col gap-2">
					<dt className="order-2">
						<MonoLabel>{item.caption}</MonoLabel>
					</dt>
					<dd className="order-1">
						<DisplayHeading
							as="h3"
							className={cn("text-4xl tabular-nums sm:text-5xl", item.accent && "text-primary")}
						>
							{item.value}
						</DisplayHeading>
					</dd>
				</div>
			))}
		</dl>
	);
}
```

```tsx
// packages/ui/src/components/numbered-cards.tsx
import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

export type NumberedCard = { key: string; title: string; body?: ReactNode; icon?: ReactNode };

/** 01 / 02 / 03 editorial cards on the raised surface. */
export function NumberedCards({ cards, className }: { cards: NumberedCard[]; className?: string }) {
	if (cards.length === 0) return null;
	return (
		<ol className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
			{cards.map((card, index) => (
				<li key={card.key} className="flex flex-col gap-3 rounded-[1.25rem] bg-card p-5">
					<div className="flex items-center justify-between">
						<MonoLabel>{String(index + 1).padStart(2, "0")}</MonoLabel>
						{card.icon}
					</div>
					<p className="font-light text-foreground text-xl tracking-[-0.01em]">{card.title}</p>
					{card.body ? <div className="text-muted-foreground text-sm">{card.body}</div> : null}
				</li>
			))}
		</ol>
	);
}
```

```tsx
// packages/ui/src/components/segment-label-with-count.tsx
/** Two-line `SegmentedPillToolbar` option label: name + quiet count. */
export function SegmentLabelWithCount({ label, count }: { label: string; count: string }) {
	return (
		<span className="flex flex-col items-center leading-tight">
			<span>{label}</span>
			<span className="font-mono text-[10px] text-muted-foreground uppercase tracking-[0.08em]">
				{count}
			</span>
		</span>
	);
}
```

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -E "packages/ui/src/components/(mono-label|display-heading|inset-frame|stat-strip|numbered-cards|segment-label-with-count)"`
Expected: no output.
Run: `bunx biome check --write packages/ui/src/components/mono-label.tsx packages/ui/src/components/display-heading.tsx packages/ui/src/components/inset-frame.tsx packages/ui/src/components/stat-strip.tsx packages/ui/src/components/numbered-cards.tsx packages/ui/src/components/segment-label-with-count.tsx`

- [ ] **Step 3: Commit (after go)**

```bash
git add packages/ui/src/components/mono-label.tsx packages/ui/src/components/display-heading.tsx packages/ui/src/components/inset-frame.tsx packages/ui/src/components/stat-strip.tsx packages/ui/src/components/numbered-cards.tsx packages/ui/src/components/segment-label-with-count.tsx
git commit -m "feat(ui): mono label, display heading, inset frame, stat strip, numbered cards"
```

---

### Task 8: Web client hooks + hero clip rule

**Files:**
- Create: `apps/web/src/lib/game-media-credits-client.ts`
- Create: `apps/web/src/lib/game-hero-clips.ts`, test `apps/web/src/lib/game-hero-clips.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/src/lib/game-hero-clips.test.ts
import { describe, expect, test } from "bun:test";
import { shouldPlayHeroClips } from "./game-hero-clips";

const ok = { clipCount: 3, reducedMotion: false, softwareGpu: false, saveData: false };

describe("shouldPlayHeroClips", () => {
	test("plays when clips exist and nothing opts out", () => {
		expect(shouldPlayHeroClips(ok)).toBe(true);
	});

	test.each([
		["no clips", { ...ok, clipCount: 0 }],
		["reduced motion", { ...ok, reducedMotion: true }],
		["software GPU", { ...ok, softwareGpu: true }],
		["Save-Data", { ...ok, saveData: true }],
	])("falls back to stills: %s", (_name, input) => {
		expect(shouldPlayHeroClips(input)).toBe(false);
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/web/src/lib/game-hero-clips.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/web/src/lib/game-hero-clips.ts
export type HeroClipConditions = {
	clipCount: number;
	reducedMotion: boolean;
	softwareGpu: boolean;
	saveData: boolean;
};

/** Moving hero only when it is cheap and welcome; otherwise the still backdrop. */
export function shouldPlayHeroClips(input: HeroClipConditions): boolean {
	return input.clipCount > 0 && !input.reducedMotion && !input.softwareGpu && !input.saveData;
}

/** `navigator.connection.saveData` — absent in Safari/Firefox (treated as false). */
export function readSaveData(): boolean {
	if (typeof navigator === "undefined") return false;
	return (
		(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
	);
}
```

```ts
// apps/web/src/lib/game-media-credits-client.ts
"use client";

import { useEffect, useState } from "react";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Mirrors `GameMedia` in `apps/server/src/lib/game-steam-media.ts`. */
export type GameMediaTrailer = {
	id: string;
	name: string;
	thumbnailUrl: string;
	highlight: boolean;
	source: { kind: "hls"; url: string } | { kind: "youtube"; videoId: string };
};
export type GameMediaClip = { mp4Url: string; webmUrl: string | null };
export type GameMediaScreen = { thumbUrl: string; fullUrl: string };
export type GameMedia = {
	trailers: GameMediaTrailer[];
	clips: GameMediaClip[];
	screens: GameMediaScreen[];
};

/** Mirrors `GameCredits` in `apps/server/src/lib/game-credits-merge.ts`. */
export type GameCreditPerson = { name: string; imageUrl: string | null; tmdbPersonId: number | null };
export type GameCastEntry = {
	character: string;
	characterImageUrl: string | null;
	actor: GameCreditPerson | null;
};
export type GameCrewEntry = {
	role: "director" | "writer" | "composer" | "designer" | "producer";
} & GameCreditPerson;
export type GameCredits = { cast: GameCastEntry[]; crew: GameCrewEntry[] };

export type GameResource<T> =
	| { status: "loading" }
	| { status: "ready"; data: T }
	| { status: "error" };

function useGameResource<T>(gameId: number, path: "media" | "credits"): GameResource<T> {
	const [state, setState] = useState<GameResource<T>>({ status: "loading" });
	useEffect(() => {
		const controller = new AbortController();
		setState({ status: "loading" });
		fetch(`${stillApiOrigin()}/api/games/${gameId}/${path}`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) {
					setState({ status: "error" });
					return;
				}
				setState({ status: "ready", data: (await res.json()) as T });
			})
			.catch((error: unknown) => {
				// AbortError on unmount is expected — never surface it.
				if (error instanceof DOMException && error.name === "AbortError") return;
				setState({ status: "error" });
			});
		return () => controller.abort();
	}, [gameId, path]);
	return state;
}

export function useGameMedia(gameId: number): GameResource<GameMedia> {
	return useGameResource<GameMedia>(gameId, "media");
}

export function useGameCredits(gameId: number): GameResource<GameCredits> {
	return useGameResource<GameCredits>(gameId, "credits");
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/web/src/lib/game-hero-clips.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit (after go)**

```bash
git add apps/web/src/lib/game-media-credits-client.ts apps/web/src/lib/game-hero-clips.ts apps/web/src/lib/game-hero-clips.test.ts
git commit -m "feat(games): client hooks for media and credits; hero clip rule"
```

---

### Task 9: Stat strip data

**Files:**
- Create: `apps/web/src/lib/game-stat-strip.ts`, test `apps/web/src/lib/game-stat-strip.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/src/lib/game-stat-strip.test.ts
import { describe, expect, test } from "bun:test";
import { buildGameStats } from "./game-stat-strip";

describe("buildGameStats", () => {
	test("time to beat, critics, Sense score (accent), Sense ratings", () => {
		expect(
			buildGameStats({ mainAndExtras: 58, criticScore: 96, senseAverage: 8.4, senseRatings: 4210 }),
		).toEqual([
			{ key: "beat", value: "58h", caption: "Main + extras" },
			{ key: "critics", value: "96", caption: "Critics" },
			{ key: "score", value: "8.4", caption: "Sense score", accent: true },
			{ key: "ratings", value: "4.2k", caption: "Sense ratings" },
		]);
	});

	test("hides the strip when fewer than two figures have data", () => {
		expect(
			buildGameStats({ mainAndExtras: null, criticScore: 80, senseAverage: null, senseRatings: 0 }),
		).toEqual([]);
	});

	test("prints a perfect score as 10, not 10.0", () => {
		const stats = buildGameStats({ mainAndExtras: 10, criticScore: null, senseAverage: 10, senseRatings: 3 });
		expect(stats.find((s) => s.key === "score")?.value).toBe("10");
	});
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `bun test apps/web/src/lib/game-stat-strip.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// apps/web/src/lib/game-stat-strip.ts
import type { StatStripItem } from "@still/ui/components/stat-strip";

const MIN_FIGURES = 2;

function compact(n: number): string {
	return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

/** `senseAverage` is the detail payload's `community.averageRating`, already 0–10 display. */
export function buildGameStats(input: {
	mainAndExtras: number | null | undefined;
	criticScore: number | null | undefined;
	senseAverage: number | null | undefined;
	senseRatings: number;
}): StatStripItem[] {
	const items: StatStripItem[] = [];
	if (input.mainAndExtras != null && input.mainAndExtras > 0) {
		items.push({ key: "beat", value: `${Math.round(input.mainAndExtras)}h`, caption: "Main + extras" });
	}
	if (input.criticScore != null) {
		items.push({ key: "critics", value: String(Math.round(input.criticScore)), caption: "Critics" });
	}
	if (input.senseAverage != null) {
		const value = input.senseAverage >= 10 ? "10" : input.senseAverage.toFixed(1);
		items.push({ key: "score", value, caption: "Sense score", accent: true });
	}
	if (input.senseRatings > 0) {
		items.push({ key: "ratings", value: compact(input.senseRatings), caption: "Sense ratings" });
	}
	return items.length >= MIN_FIGURES ? items : [];
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `bun test apps/web/src/lib/game-stat-strip.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (after go)**

```bash
git add apps/web/src/lib/game-stat-strip.ts apps/web/src/lib/game-stat-strip.test.ts
git commit -m "feat(games): stat strip figures"
```

---

### Task 10: Media player (HLS / YouTube / clip / still)

**Files:**
- Modify: `apps/web/package.json` (add `hls.js`)
- Create: `apps/web/src/components/games/game-media-player.tsx`

- [ ] **Step 1: Add the dependency**

Run: `cd apps/web && bun add hls.js && cd ../..`
Expected: `hls.js` appears in `apps/web/package.json` dependencies, and the root `bun.lock` updates.

- [ ] **Step 2: Write the player**

```tsx
// apps/web/src/components/games/game-media-player.tsx
"use client";

import IconCircleXmarkFill from "@still/ui/icons/circle-xmark-fill";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { APP_MODAL_OVERLAY_CLASS } from "@/lib/app-modal-layer";

export type GameMediaItem =
	| { kind: "hls"; url: string; title: string }
	| { kind: "youtube"; videoId: string; title: string }
	| { kind: "clip"; mp4Url: string; webmUrl: string | null; title: string }
	| { kind: "image"; url: string; title: string };

function HlsVideo({ url, title }: { url: string; title: string }) {
	const ref = useRef<HTMLVideoElement>(null);
	useEffect(() => {
		const video = ref.current;
		if (!video) return;
		// Safari plays HLS natively; everyone else loads hls.js on demand.
		if (video.canPlayType("application/vnd.apple.mpegurl")) {
			video.src = url;
			return;
		}
		let destroyed = false;
		let hls: { destroy(): void } | null = null;
		import("hls.js")
			.then(({ default: Hls }) => {
				if (destroyed || !Hls.isSupported()) return;
				const instance = new Hls();
				instance.loadSource(url);
				instance.attachMedia(video);
				hls = instance;
			})
			.catch((error: unknown) => console.error("[games] hls.js failed to load", error));
		return () => {
			destroyed = true;
			hls?.destroy();
		};
	}, [url]);
	return (
		<video
			ref={ref}
			className="size-full bg-black object-contain"
			controls
			autoPlay
			playsInline
			aria-label={title}
		>
			<track kind="captions" />
		</video>
	);
}

function PlayerBody({ item }: { item: GameMediaItem }) {
	switch (item.kind) {
		case "hls":
			return <HlsVideo url={item.url} title={item.title} />;
		case "youtube":
			return (
				<iframe
					className="size-full"
					src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1`}
					title={item.title}
					allow="autoplay; encrypted-media; picture-in-picture"
					allowFullScreen
				/>
			);
		case "clip":
			return (
				<video
					className="size-full bg-black object-contain"
					autoPlay
					loop
					muted
					playsInline
					controls
					aria-label={item.title}
				>
					{item.webmUrl ? <source src={item.webmUrl} type="video/webm" /> : null}
					<source src={item.mp4Url} type="video/mp4" />
				</video>
			);
		case "image":
			// biome-ignore lint/performance/noImgElement: Steam/IGDB full-size stills, already sized by the CDN.
			return <img src={item.url} alt={item.title} className="size-full object-contain" />;
	}
}

/** Full-screen viewer above the app chrome; Escape or the close pill dismisses. */
export function GameMediaPlayer({
	item,
	onClose,
}: {
	item: GameMediaItem | null;
	onClose: () => void;
}) {
	useEffect(() => {
		if (!item) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [item, onClose]);

	if (!item || typeof document === "undefined") return null;
	return createPortal(
		<div className={APP_MODAL_OVERLAY_CLASS} role="dialog" aria-modal="true" aria-label={item.title}>
			<div className="relative aspect-video w-[min(100vw,90rem)] overflow-hidden md:rounded-[1.5rem]">
				<PlayerBody item={item} />
				<button
					type="button"
					onClick={onClose}
					className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-full bg-background/80 text-foreground"
					aria-label="Close"
				>
					<IconCircleXmarkFill className="size-5" aria-hidden />
				</button>
			</div>
		</div>,
		document.body,
	);
}
```

- [ ] **Step 3: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep game-media-player`
Expected: no output. If `IconCircleXmarkFill` rejects `className`/`aria-hidden`, check its props at `packages/ui/src/icons/circle-xmark-fill.tsx` and pass what it accepts.
Run: `bunx biome check --write apps/web/src/components/games/game-media-player.tsx`

- [ ] **Step 4: Commit (after go)**

```bash
git add apps/web/package.json bun.lock apps/web/src/components/games/game-media-player.tsx
git commit -m "feat(games): full-screen media player with lazy HLS"
```

---

### Task 11: Media frame (Trailers / Gameplay / Screens)

**Files:**
- Create: `apps/web/src/components/games/game-media-frame.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/games/game-media-frame.tsx
"use client";

import { InsetFrame } from "@still/ui/components/inset-frame";
import { MonoLabel } from "@still/ui/components/mono-label";
import { SegmentLabelWithCount } from "@still/ui/components/segment-label-with-count";
import { useMemo, useRef, useState } from "react";
import { type GameMediaItem, GameMediaPlayer } from "@/components/games/game-media-player";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type { GameMedia } from "@/lib/game-media-credits-client";

type MediaTab = "trailers" | "gameplay" | "screens";
const MEDIA_TABS: readonly MediaTab[] = ["trailers", "gameplay", "screens"];
const ROW_COUNT = 4;
const TAB_LABEL: Record<MediaTab, string> = { trailers: "Trailers", gameplay: "Gameplay", screens: "Screens" };
const TAB_UNIT: Record<MediaTab, string> = { trailers: "videos", gameplay: "clips", screens: "shots" };

type Tile = {
	key: string;
	thumb: string | null;
	item: GameMediaItem;
	hoverClip: { mp4Url: string; webmUrl: string | null } | null;
};

function tilesFor(media: GameMedia, tab: MediaTab, title: string): Tile[] {
	if (tab === "trailers") {
		return media.trailers.map((trailer) => ({
			key: trailer.id,
			thumb: trailer.thumbnailUrl,
			hoverClip: null,
			item:
				trailer.source.kind === "hls"
					? { kind: "hls", url: trailer.source.url, title: trailer.name }
					: { kind: "youtube", videoId: trailer.source.videoId, title: trailer.name },
		}));
	}
	if (tab === "gameplay") {
		return media.clips.map((clip, index) => ({
			key: clip.mp4Url,
			thumb: null,
			hoverClip: clip,
			item: { kind: "clip", mp4Url: clip.mp4Url, webmUrl: clip.webmUrl, title: `${title} gameplay ${index + 1}` },
		}));
	}
	return media.screens.map((screen, index) => ({
		key: screen.fullUrl,
		thumb: screen.thumbUrl,
		hoverClip: null,
		item: { kind: "image", url: screen.fullUrl, title: `${title} screenshot ${index + 1}` },
	}));
}

function MediaTile({ tile, onOpen }: { tile: Tile; onOpen: (item: GameMediaItem) => void }) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const playOnHover = () => {
		// Hover play only where hover exists — touch devices tap to open.
		if (window.matchMedia("(hover: hover)").matches) videoRef.current?.play().catch(() => {});
	};
	return (
		<button
			type="button"
			onClick={() => onOpen(tile.item)}
			onPointerEnter={playOnHover}
			onPointerLeave={() => videoRef.current?.pause()}
			className="group relative aspect-video overflow-hidden rounded-xl bg-card"
			aria-label={`Open ${tile.item.title}`}
		>
			{tile.hoverClip ? (
				<video ref={videoRef} muted loop playsInline preload="metadata" className="size-full object-cover">
					{tile.hoverClip.webmUrl ? <source src={tile.hoverClip.webmUrl} type="video/webm" /> : null}
					<source src={tile.hoverClip.mp4Url} type="video/mp4" />
				</video>
			) : tile.thumb ? (
				// biome-ignore lint/performance/noImgElement: Steam/IGDB/YouTube CDN thumbs render unoptimized.
				<img
					src={tile.thumb}
					alt=""
					loading="lazy"
					className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
				/>
			) : null}
		</button>
	);
}

/** Dark inset frame: Trailers / Gameplay / Screens, one row, "Show all" sheet. Hidden when empty. */
export function GameMediaFrame({ media, title }: { media: GameMedia; title: string }) {
	const counts: Record<MediaTab, number> = {
		trailers: media.trailers.length,
		gameplay: media.clips.length,
		screens: media.screens.length,
	};
	const available = MEDIA_TABS.filter((tab) => counts[tab] > 0);
	const [tab, setTab] = useState<MediaTab>(available[0] ?? "trailers");
	const [playing, setPlaying] = useState<GameMediaItem | null>(null);
	const [sheetOpen, setSheetOpen] = useState(false);
	const tiles = useMemo(() => tilesFor(media, tab, title), [media, tab, title]);
	if (available.length === 0) return null;

	const total = counts.trailers + counts.gameplay + counts.screens;
	return (
		<InsetFrame tone="background" className="mx-auto w-full max-w-6xl">
			<div className="flex flex-col items-center gap-5">
				<MonoLabel>Media · {title}</MonoLabel>
				{available.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="game-media-tabs"
						aria-label="Media type"
						value={tab}
						onChange={setTab}
						className="bg-card"
						indicatorClassName="bg-background"
						options={available.map((id) => ({
							id,
							label: <SegmentLabelWithCount label={TAB_LABEL[id]} count={`${counts[id]} ${TAB_UNIT[id]}`} />,
						}))}
					/>
				) : null}
				<div className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
					{tiles.slice(0, ROW_COUNT).map((tile) => (
						<MediaTile key={tile.key} tile={tile} onOpen={setPlaying} />
					))}
				</div>
				{total > ROW_COUNT ? (
					<button type="button" onClick={() => setSheetOpen(true)} className="rounded-full bg-card px-5 py-2.5">
						<MonoLabel className="text-foreground">Show all {total}</MonoLabel>
					</button>
				) : null}
			</div>
			<DetailVaulSheet open={sheetOpen} onOpenChange={setSheetOpen} title={`${title} media`} appStack>
				<div className="flex flex-col gap-8 px-5 pb-10">
					{available.map((section) => (
						<section key={section} className="flex flex-col gap-3">
							<MonoLabel>{TAB_LABEL[section]}</MonoLabel>
							<div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
								{tilesFor(media, section, title).map((tile) => (
									<MediaTile key={tile.key} tile={tile} onOpen={setPlaying} />
								))}
							</div>
						</section>
					))}
				</div>
			</DetailVaulSheet>
			<GameMediaPlayer item={playing} onClose={() => setPlaying(null)} />
		</InsetFrame>
	);
}
```

The player sits at `z-[250]` and the sheet uses `appStack` (`z-[60]`), so a tile opened from inside the sheet plays above it.

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep game-media-frame` → no output.
Run: `bunx biome check --write apps/web/src/components/games/game-media-frame.tsx`

- [ ] **Step 3: Commit (after go)**

```bash
git add apps/web/src/components/games/game-media-frame.tsx
git commit -m "feat(games): media frame with trailers, gameplay clips and screens"
```

---

### Task 12: Moving hero backdrop

**Files:**
- Create: `apps/web/src/components/games/game-hero-clip-backdrop.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/games/game-hero-clip-backdrop.tsx
"use client";

import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	ListingDetailBackdrop,
	type ListingDetailBackdropSlide,
} from "@/components/detail/listing-detail-backdrop";
import type { GameMediaClip } from "@/lib/game-media-credits-client";
import { readSaveData, shouldPlayHeroClips } from "@/lib/game-hero-clips";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

/** A clip never holds the hero longer than this, even if the file is long. */
const MAX_CLIP_MS = 12_000;
const CROSSFADE_S = 1.6;

/**
 * Game hero: muted gameplay clips cycle with the same blurred crossfade as the
 * still backdrop. Falls back to stills when clips are missing or unwelcome.
 */
export function GameHeroClipBackdrop({
	clips,
	fallbackSlides,
	className,
}: {
	clips: GameMediaClip[];
	fallbackSlides: ListingDetailBackdropSlide[];
	className?: string;
}) {
	const reducedMotion = useReducedMotion() ?? false;
	const softwareGpu = useSoftwareGpuRendering();
	// Start as "save data" so SSR and the first client paint both show stills (no hydration mismatch).
	const [saveData, setSaveData] = useState(true);
	useEffect(() => setSaveData(readSaveData()), []);
	const play = shouldPlayHeroClips({ clipCount: clips.length, reducedMotion, softwareGpu, saveData });

	const [index, setIndex] = useState(0);
	const videoRef = useRef<HTMLVideoElement>(null);
	const next = useCallback(() => setIndex((i) => (i + 1) % Math.max(clips.length, 1)), [clips.length]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: restart the hold for each clip index.
	useEffect(() => {
		if (!play) return;
		const id = window.setTimeout(next, MAX_CLIP_MS);
		return () => window.clearTimeout(id);
	}, [play, index, next]);

	useEffect(() => {
		if (!play) return;
		const onVisibility = () => {
			const video = videoRef.current;
			if (!video) return;
			if (document.hidden) video.pause();
			else video.play().catch(() => {});
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [play]);

	if (!play) {
		return fallbackSlides.length > 0 ? (
			<ListingDetailBackdrop slides={fallbackSlides} className={className} />
		) : null;
	}
	const clip = clips[index % clips.length];
	if (!clip) return null;
	return (
		<div
			aria-hidden
			className={cn(
				"pointer-events-none absolute inset-x-0 top-0 z-0 h-(--detail-hero-backdrop-h) overflow-hidden rounded-t-[inherit]",
				className,
			)}
		>
			<AnimatePresence initial={false}>
				<motion.div
					key={clip.mp4Url}
					className="absolute inset-0"
					initial={{ opacity: 0, filter: "blur(12px)" }}
					animate={{ opacity: 1, filter: "blur(0px)" }}
					exit={{ opacity: 0, filter: "blur(12px)" }}
					transition={{ duration: CROSSFADE_S, ease: "easeInOut" }}
				>
					{/* Only the active clip is mounted, so only it downloads. */}
					<video
						ref={videoRef}
						className="size-full object-cover object-center"
						autoPlay
						muted
						playsInline
						preload="auto"
						onEnded={next}
					>
						{clip.webmUrl ? <source src={clip.webmUrl} type="video/webm" /> : null}
						<source src={clip.mp4Url} type="video/mp4" />
					</video>
				</motion.div>
			</AnimatePresence>
			{/* Same scrim as ListingDetailBackdrop: pills stay legible, the bottom melts into the card. */}
			<div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_45%,transparent)_0%,transparent_24%,transparent_42%,color-mix(in_oklab,var(--card)_55%,transparent)_68%,color-mix(in_oklab,var(--card)_92%,transparent)_88%,var(--card)_100%)]" />
		</div>
	);
}
```

The spec asks that only the active clip load. That's met by mounting only the active clip, which makes the spec's `preload="none"` on the others moot.

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep game-hero-clip-backdrop` → no output.
Run: `bunx biome check --write apps/web/src/components/games/game-hero-clip-backdrop.tsx`

- [ ] **Step 3: Commit (after go)**

```bash
git add apps/web/src/components/games/game-hero-clip-backdrop.tsx
git commit -m "feat(games): moving gameplay hero with still fallback"
```

---

### Task 13: Cast & crew arc for games

**Files:**
- Create: `apps/web/src/components/games/game-cast-arc.tsx`

This reuses the arc maths in `apps/web/src/lib/movie-cast-crew-arc.ts`. Same order as movies: `reorderForCenterArc` once on the full list with `CAST_CREW_ARC_SLOT_COUNT`, as `mapCastToArcCards` does, then `sliceArcCenterCards` per breakpoint, as `MovieCastCrewArcRow` does. Taps reuse the filmography drawer (`openPersonFilmography({ personId, name, profilePath, roleHint })`, with `personId` a TMDb person id). The movie card is tied to TMDb profile paths, so games get their own card.

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/games/game-cast-arc.tsx
"use client";

import { DisplayHeading } from "@still/ui/components/display-heading";
import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { openPersonFilmography } from "@/components/movie/person-filmography-drawer";
import type { GameCastEntry, GameCredits, GameCrewEntry } from "@/lib/game-media-credits-client";
import {
	arcRowVisualForSlot,
	CAST_CREW_ARC_COLUMN_BLEED_CLASSNAME,
	CAST_CREW_ARC_EDGE_OFFSET_PX,
	CAST_CREW_ARC_MOBILE_CURVE_SCALE,
	CAST_CREW_ARC_MOBILE_EDGE_OFFSET_PX,
	CAST_CREW_ARC_MOBILE_SLOT_COUNT,
	CAST_CREW_ARC_SLOT_COUNT,
	reorderForCenterArc,
	sliceArcCenterCards,
} from "@/lib/movie-cast-crew-arc";

type ArcCard = {
	key: string;
	title: string;
	subtitle: string | null;
	imageUrl: string | null;
	badgeUrl: string | null;
	tmdbPersonId: number | null;
	personName: string | null;
};

const CREW_LABEL: Record<GameCrewEntry["role"], string> = {
	director: "Director",
	writer: "Writer",
	composer: "Composer",
	designer: "Designer",
	producer: "Producer",
};

function castCard(entry: GameCastEntry): ArcCard {
	return {
		key: `cast-${entry.character}`,
		title: entry.character,
		subtitle: entry.actor?.name ?? null,
		// Character art first; the actor's photo stands in when IGDB has none.
		imageUrl: entry.characterImageUrl ?? entry.actor?.imageUrl ?? null,
		badgeUrl: entry.characterImageUrl ? (entry.actor?.imageUrl ?? null) : null,
		tmdbPersonId: entry.actor?.tmdbPersonId ?? null,
		personName: entry.actor?.name ?? null,
	};
}

function crewCard(entry: GameCrewEntry): ArcCard {
	return {
		key: `crew-${entry.role}-${entry.name}`,
		title: entry.name,
		subtitle: CREW_LABEL[entry.role],
		imageUrl: entry.imageUrl,
		badgeUrl: null,
		tmdbPersonId: entry.tmdbPersonId,
		personName: entry.name,
	};
}

/** Match Tailwind `sm` — fewer arc slots below it (same rule as the movie arc). */
function useSlotLimit(): number {
	const [limit, setLimit] = useState(CAST_CREW_ARC_MOBILE_SLOT_COUNT);
	useEffect(() => {
		const mq = window.matchMedia("(min-width: 640px)");
		const sync = () =>
			setLimit(mq.matches ? CAST_CREW_ARC_SLOT_COUNT : CAST_CREW_ARC_MOBILE_SLOT_COUNT);
		sync();
		mq.addEventListener("change", sync);
		return () => mq.removeEventListener("change", sync);
	}, []);
	return limit;
}

function ArcCardBody({ card }: { card: ArcCard }) {
	return (
		<div className="relative aspect-3/4 overflow-hidden rounded-[1.5rem] bg-card sm:rounded-[1.85rem] lg:rounded-[2rem]">
			{card.imageUrl ? (
				// biome-ignore lint/performance/noImgElement: IGDB/Commons portraits render unoptimized (Commons redirects).
				<img src={card.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
			) : null}
			<div aria-hidden className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent" />
			{card.badgeUrl ? (
				// biome-ignore lint/performance/noImgElement: same as above.
				<img
					src={card.badgeUrl}
					alt=""
					loading="lazy"
					className="absolute top-2 right-2 size-8 rounded-full object-cover sm:size-9"
				/>
			) : null}
			<div className="absolute inset-x-0 bottom-0 px-2 pb-2 text-center">
				<p className="line-clamp-1 font-semibold text-[11px] text-white leading-tight sm:text-xs">
					{card.title}
				</p>
				{card.subtitle ? (
					<p className="mt-0.5 line-clamp-1 text-[10px] text-white/65 leading-tight sm:text-[11px]">
						{card.subtitle}
					</p>
				) : null}
			</div>
		</div>
	);
}

function ArcRow({ cards, row }: { cards: ArcCard[]; row: "cast" | "crew" }) {
	const slotLimit = useSlotLimit();
	const ordered = useMemo(() => reorderForCenterArc(cards, CAST_CREW_ARC_SLOT_COUNT), [cards]);
	const visible = useMemo(() => sliceArcCenterCards(ordered, slotLimit), [ordered, slotLimit]);
	const curveScale = slotLimit < CAST_CREW_ARC_SLOT_COUNT ? CAST_CREW_ARC_MOBILE_CURVE_SCALE : 1;
	return (
		<ul
			className={cn(
				"flex w-full justify-center gap-1 sm:px-3 lg:gap-1.5 lg:px-4",
				row === "cast"
					? "items-start pb-[var(--cast-crew-arc-edge)]"
					: "items-end pt-[var(--cast-crew-arc-edge)]",
			)}
			aria-label={row === "cast" ? "Cast" : "Crew"}
		>
			{visible.map((card, slot) => {
				const { translateY } = arcRowVisualForSlot(slot, visible.length, row);
				const personId = card.tmdbPersonId;
				return (
					<li
						key={card.key}
						className="relative w-[clamp(4.25rem,17vw,5.75rem)] shrink-0 sm:w-[clamp(3.75rem,6.8vw,7.25rem)] lg:w-[clamp(4.25rem,7.2vw,8.5rem)]"
						style={{ transform: translateY ? `translateY(${translateY * curveScale}px)` : undefined }}
					>
						{personId != null ? (
							<button
								type="button"
								className="block w-full text-left"
								aria-label={`${card.title}${card.subtitle ? `, ${card.subtitle}` : ""}`}
								onClick={() =>
									openPersonFilmography({
										personId,
										name: card.personName ?? card.title,
										profilePath: null,
										roleHint: row === "cast" ? card.title : (card.subtitle ?? undefined),
									})
								}
							>
								<ArcCardBody card={card} />
							</button>
						) : (
							<ArcCardBody card={card} />
						)}
					</li>
				);
			})}
		</ul>
	);
}

/** Who plays whom: character cards on the movie arc, actor face as a corner badge; crew arc below. */
export function GameCastArc({ credits }: { credits: GameCredits }) {
	const cast = useMemo(() => credits.cast.map(castCard), [credits.cast]);
	const crew = useMemo(() => credits.crew.map(crewCard), [credits.crew]);
	if (!cast.length && !crew.length) return null;
	return (
		<section className="flex flex-col items-center gap-8 pt-2 pb-4">
			<div className="flex flex-col items-center gap-2 text-center">
				<MonoLabel>Cast &amp; crew</MonoLabel>
				<DisplayHeading className="text-3xl sm:text-4xl">Who plays whom</DisplayHeading>
			</div>
			<div
				className={cn(
					"relative flex flex-col items-center gap-5 [--cast-crew-arc-edge:var(--cast-crew-arc-edge-mobile)] sm:gap-3 sm:[--cast-crew-arc-edge:var(--cast-crew-arc-edge-desktop)]",
					CAST_CREW_ARC_COLUMN_BLEED_CLASSNAME,
				)}
				style={
					{
						"--cast-crew-arc-edge-mobile": `${CAST_CREW_ARC_MOBILE_EDGE_OFFSET_PX}px`,
						"--cast-crew-arc-edge-desktop": `${CAST_CREW_ARC_EDGE_OFFSET_PX}px`,
					} as CSSProperties
				}
			>
				{cast.length ? <ArcRow cards={cast} row="cast" /> : null}
				{crew.length ? <ArcRow cards={crew} row="crew" /> : null}
			</div>
		</section>
	);
}
```

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep game-cast-arc` → no output.
Run: `bunx biome check --write apps/web/src/components/games/game-cast-arc.tsx`

- [ ] **Step 3: Commit (after go)**

```bash
git add apps/web/src/components/games/game-cast-arc.tsx
git commit -m "feat(games): cast and crew arc with character portraits"
```

---

### Task 14: Game modes as numbered cards

**Files:**
- Modify: `apps/web/src/components/games/game-info-extras.tsx` (`GameModesSection`, ~line 130)

- [ ] **Step 1: Replace the modes list markup**

Inside `GameModesSection`, replace the first `<ul className="flex flex-wrap items-center justify-center gap-2">…</ul>` (the one mapping `extras.modes`) with:

```tsx
				<NumberedCards
					className="w-full"
					cards={extras.modes.map((mode) => {
						const Icon = modeIcon(mode);
						return {
							key: mode,
							title: mode,
							icon: <Icon className="size-4 text-muted-foreground" aria-hidden />,
						};
					})}
				/>
```

Add the import: `import { NumberedCards } from "@still/ui/components/numbered-cards";`. Leave the multiplayer-detail pills and the perspectives line unchanged.

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep game-info-extras` → no output.
Run: `bunx biome check --write apps/web/src/components/games/game-info-extras.tsx`

- [ ] **Step 3: Commit (after go)**

```bash
git add apps/web/src/components/games/game-info-extras.tsx
git commit -m "feat(games): game modes as numbered cards"
```

---

### Task 15: Wire the game page

**Files:**
- Modify: `apps/web/src/app/(app)/games/games-detail-view.tsx`

- [ ] **Step 1: Imports.** Add:

```tsx
import { StatStrip } from "@still/ui/components/stat-strip";
import { GameCastArc } from "@/components/games/game-cast-arc";
import { GameHeroClipBackdrop } from "@/components/games/game-hero-clip-backdrop";
import { GameMediaFrame } from "@/components/games/game-media-frame";
import {
	type GameCredits,
	type GameMedia,
	type GameResource,
	useGameCredits,
	useGameMedia,
} from "@/lib/game-media-credits-client";
import { buildGameStats } from "@/lib/game-stat-strip";
```

Remove the imports this task leaves unused: `ListingDetailBackdrop`, `MovieDetailStillsSection` and `isDirectGameTrailerUrl`.

- [ ] **Step 2: Hooks and hero.** In `GamesDetailView`, after `const extras = useGameExtras(game.igdbId);`:

```tsx
	const media = useGameMedia(game.igdbId);
	const credits = useGameCredits(game.igdbId);
	const heroClips = media.status === "ready" ? media.data.clips : [];
```

Replace `{hasBackdrop ? <ListingDetailBackdrop slides={backdropSlides} /> : null}` with:

```tsx
				{hasBackdrop ? (
					<GameHeroClipBackdrop clips={heroClips} fallbackSlides={backdropSlides} />
				) : null}
```

Keep `stills` and `backdropSlides` in `GamesDetailView`, because they are the hero fallback.

- [ ] **Step 3: `renderGameTab` arguments.**
  - In the argument object and its type, drop `stills` and add:
    ```tsx
    	media: GameResource<GameMedia>;
    	credits: GameResource<GameCredits>;
    ```
  - At the call site, drop `stills` and pass `media, credits`.

- [ ] **Step 4: About order.** At the very top of the `case "about":` fragment (before "Where to play"), insert:

```tsx
					<StatStrip
						className="mx-auto w-full max-w-4xl"
						items={buildGameStats({
							mainAndExtras:
								game.about.timeToBeat?.mainAndExtras ?? game.about.timeToBeat?.mainStory,
							criticScore: extras?.critics.critics?.score ?? extras?.critics.metacritic?.score,
							senseAverage: game.community.averageRating,
							senseRatings: game.community.ratingsCount,
						})}
					/>
					{media.status === "loading" ? (
						<div aria-hidden className="mx-auto h-64 w-full max-w-6xl rounded-[2rem] bg-background/60" />
					) : media.status === "ready" ? (
						<GameMediaFrame media={media.data} title={game.title} />
					) : null}
					{credits.status === "loading" ? (
						<div aria-hidden className="mx-auto h-72 w-full max-w-5xl" />
					) : credits.status === "ready" ? (
						<GameCastArc credits={credits.data} />
					) : null}
```

Then delete, at the end of the same fragment:
- the `{stills.length > 0 ? (<MovieDetailStillsSection … />) : null}` block
- the `{isDirectGameTrailerUrl(game.about.trailerUrl) ? (<MovieDetailBodySection title="Trailer"> … ) : null}` block

The skeletons are fixed height: `h-64` for media (tabs plus one tile row) and `h-72` for credits (one arc row). That keeps the page from jumping when data arrives. On error the section disappears.

- [ ] **Step 5: Type-check, lint and run every new test**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -E "games-detail-view|components/games/|lib/game-"` → no output.
Run: `bunx biome check --write "apps/web/src/app/(app)/games/games-detail-view.tsx"`
Run: `bun test apps/server/src/lib/game-steam-media.test.ts apps/server/src/lib/game-igdb-media.test.ts apps/server/src/lib/game-wikidata-credits.test.ts apps/server/src/lib/game-credits-merge.test.ts apps/server/src/lib/game-media-credits.test.ts apps/server/src/lib/game-steam-map.test.ts apps/web/src/lib/game-hero-clips.test.ts apps/web/src/lib/game-stat-strip.test.ts apps/web/src/lib/game-trailer-url.test.ts`
Expected: all PASS.

- [ ] **Step 6: Commit (after go)**

```bash
git add "apps/web/src/app/(app)/games/games-detail-view.tsx"
git commit -m "feat(games): stat strip, media frame, moving hero and cast on game pages"
```

---

### Task 16: Browser verification

No code. This proves the feature end to end on the dev server (`bun dev`, web `:3001`), using the built-in browser tools.

- [ ] **Step 1:** Open Elden Ring's page; find it with the ⌘K Games tab.
  - The hero plays a muted clip, then crossfades to the next.
  - The stat strip shows at least two figures, with the Sense score in the accent color.
  - The media frame shows Trailers / Gameplay / Screens with counts. Hovering a Gameplay tile plays it. Clicking a trailer opens the full-screen player, and HLS plays in Chrome.
  - `read_console_messages` with `onlyErrors: true` shows no new errors.
- [ ] **Step 2:** Cyberpunk 2077: the cast arc includes "Johnny Silverhand" with "Keanu Reeves" under it and an actor badge, and tapping it opens the filmography drawer.
- [ ] **Step 3:** Red Dead Redemption 2: the cast shows IGDB characters with no actor line, and the section renders without errors.
- [ ] **Step 4:** A non-Steam game (a Nintendo exclusive): the Trailers tab has YouTube tiles that open in the player, and there is no Gameplay tab.
- [ ] **Step 5:** Reduced motion: emulate `prefers-reduced-motion: reduce` (DevTools Rendering panel or the OS setting) and reload Elden Ring. The hero shows stills.
- [ ] **Step 6:** Take a screenshot of each page as proof for the human.

---

## Spec coverage

| Spec item | Task |
|---|---|
| Steam HLS trailers, clips, screens; host allowlist | 1 |
| `resolveGameTrailerUrl` + `isDirectGameTrailerUrl` HLS | 2 |
| IGDB fallback for non-Steam games | 3 |
| Wikidata both credit shapes, crew, TMDb id, Commons images | 4 |
| Merge with IGDB characters, ordering, accent-insensitive | 5 |
| 24h cache, outages not cached, two routes, 503 | 6 |
| MonoLabel, DisplayHeading, InsetFrame, StatStrip, NumberedCards, two-line labels | 7 |
| Client loading after paint, AbortError swallowed | 8 |
| Stat strip contents + hide rule | 9 |
| Full-screen player, lazy `hls.js`, Safari native | 10 |
| Media frame, tab counts, hover play on `(hover: hover)`, "Show all" sheet | 11 |
| Moving hero + fallbacks (reduced motion, software GPU, Save-Data), pause when hidden | 12 |
| Cast arc with actor badge, crew arc, TMDb link | 13 |
| Numbered cards for modes | 14 |
| Page order, old Stills/Trailer removed, skeletons | 15 |
| Grayscale + one accent | 7 (neutral tokens only), 9 (`accent` on Sense score) |
| Browser checks | 16 |
