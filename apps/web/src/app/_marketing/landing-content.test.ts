import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
	LANDING_BENTO,
	LANDING_CLOSING,
	LANDING_FAQ,
	LANDING_FOOTER,
	LANDING_HERO,
	LANDING_LOG,
	LANDING_LOOK_AROUND,
	LANDING_METADATA_DESCRIPTION,
	LANDING_NAV,
	LANDING_PROFILE,
	LANDING_SIGN_UP,
	LANDING_TASTE,
	LANDING_TOP_CARDS,
	LANDING_WALL,
	type LandingShelfItem,
} from "./landing-content";

/** App Router page file for each public route the landing links to. */
const ROUTE_PAGE_FILES: Record<string, string> = {
	"/": "page.tsx",
	"/home": "(app)/home/page.tsx",
	"/games": "(app)/games/page.tsx",
	"/games/:id": "(app)/games/[id]/page.tsx",
	"/movies/:id": "(app)/movies/[id]/page.tsx",
	"/tv/:id": "(app)/tv/[id]/page.tsx",
	"/companion": "companion/page.tsx",
	"/pricing": "pricing/page.tsx",
	"/roadmap": "roadmap/page.tsx",
	"/sign-in": "(auth)/sign-in/page.tsx",
	"/sign-up": "(auth)/sign-up/page.tsx",
	"/privacy": "(legal)/privacy/page.tsx",
	"/terms": "(legal)/terms/page.tsx",
	"/cookies": "(legal)/cookies/page.tsx",
	"/refunds": "(legal)/refunds/page.tsx",
	"/trust": "(legal)/trust/page.tsx",
	"/changelog": "(app)/changelog/page.tsx",
};

const APP_DIR = join(import.meta.dir, "..");

function expectRouteExists(href: string) {
	const path = href.split("?")[0] ?? href;
	const pageFile =
		ROUTE_PAGE_FILES[path.replace(/^\/(tv|movies|games)\/\d+$/, "/$1/:id")];
	expect(pageFile, `no known page for ${href}`).toBeDefined();
	expect(existsSync(join(APP_DIR, pageFile as string))).toBe(true);
}

describe("landing v2 content", () => {
	test("every link on the page points at an existing route", () => {
		const hrefs = [
			LANDING_NAV.home.href,
			LANDING_NAV.signIn.href,
			LANDING_SIGN_UP.href,
			LANDING_LOOK_AROUND.href,
			...LANDING_TOP_CARDS.items.map((card) => card.link.href),
			...LANDING_NAV.links.map((link) => link.href),
			...LANDING_BENTO.tiles.flatMap((tile) =>
				"href" in tile ? [tile.href] : [],
			),
			...LANDING_FOOTER.columns.flatMap((column) =>
				column.links.map((link) => link.href),
			),
		];
		for (const href of hrefs) expectRouteExists(href);
	});

	test("nav lists what to browse first, then Extensions and Pricing", () => {
		expect(LANDING_NAV.links.map((link) => link.label)).toEqual([
			"Movies",
			"Shows",
			"Games",
			"Extensions",
			"Pricing",
		]);
	});

	test("footer has no duplicate links and no pages that don't exist yet", () => {
		const labels = LANDING_FOOTER.columns.flatMap((column) =>
			column.links.map((link) => link.label),
		);
		expect(new Set(labels).size).toBe(labels.length);
		for (const missing of ["Accessibility", "Help Center", "Contact"]) {
			expect(labels).not.toContain(missing);
		}
		expect(LANDING_FOOTER.tmdbAttribution).toContain("TMDB");
	});

	test("profile has a 5-title shelf for every interest tab", () => {
		expect(LANDING_PROFILE.tabs.map((tab) => tab.label)).toEqual([
			"Movies",
			"Shows",
			"Anime",
			"Games",
		]);
		for (const tab of LANDING_PROFILE.tabs) {
			expect(LANDING_PROFILE.shelves[tab.id]).toHaveLength(5);
			expect(LANDING_PROFILE.scenes[tab.id].picture).toBeTruthy();
		}
	});

	test("venue chips use In theaters, never In cinemas", () => {
		const movie = LANDING_LOG.examples.find(
			(example) => example.id === "movie",
		);
		expect(movie?.options.map((option) => option.label)).toEqual([
			"In theaters",
			"At home",
		]);
	});

	test("no section ships an empty label, heading or body", () => {
		const strings = [
			...LANDING_HERO.headlineLines,
			LANDING_HERO.subline,
			LANDING_WALL.heading,
			LANDING_WALL.body,
			LANDING_LOG.heading,
			LANDING_LOG.body,
			LANDING_TASTE.heading,
			LANDING_TASTE.body,
			...LANDING_BENTO.tiles.flatMap((tile) => [tile.label, tile.body]),
			...LANDING_FAQ.items.flatMap((item) => [item.question, item.answer]),
			...LANDING_CLOSING.headingLines,
			LANDING_SIGN_UP.label,
		];
		for (const value of strings) expect(value.trim().length).toBeGreaterThan(0);
	});

	test("every local image the page references exists in public/", () => {
		const publicDir = join(APP_DIR, "..", "..", "public");
		const localImages = [
			LANDING_PROFILE.person.portrait,
			...LANDING_BENTO.activity.map((row) => row.portrait),
			...LANDING_TASTE.people.map((person) => person.portrait),
		];
		const missing = localImages.filter(
			(path) => !existsSync(join(publicDir, path)),
		);
		expect(missing).toEqual([]);
	});

	test("every title shown is real, with its own TMDB or IGDB artwork", () => {
		const items: LandingShelfItem[] = [
			...Object.values(LANDING_PROFILE.shelves).flat(),
			...LANDING_WALL.rows.flat().map((cover) => cover.item),
			...LANDING_LOG.examples.map((example) => example.item),
			...LANDING_TASTE.shared,
			...LANDING_BENTO.lists.flatMap((list) => [...list.items]),
			...LANDING_BENTO.activity.map((row) => row.item),
		];
		for (const item of items) {
			if (item.kind === "tmdb") expect(item.posterPath).toMatch(/^\/\w+\.jpg$/);
			else expect(item.cover).toStartWith("https://images.igdb.com/");
		}
		const pictures = [
			...LANDING_TOP_CARDS.items.map((card) => card.picture),
			...LANDING_LOG.examples.map((example) => example.picture),
			...Object.values(LANDING_PROFILE.scenes).map((scene) => scene.picture),
		];
		for (const picture of pictures) {
			expect(picture).toMatch(
				/^https:\/\/(image\.tmdb\.org|images\.igdb\.com)\//,
			);
		}
	});

	test("every full-width picture has its large file", () => {
		const files = [
			...LANDING_LOG.examples.map((example) => example.widePicture),
			...Object.values(LANDING_PROFILE.scenes).map(
				(scene) => scene.widePicture,
			),
			LANDING_CLOSING.picture,
		];
		for (const file of files) {
			expect(existsSync(join(import.meta.dir, "../../../public", file))).toBe(
				true,
			);
		}
	});

	test("no copy on the page promises a waitlist or an invite code", () => {
		const access = LANDING_FAQ.items.find((item) => item.id === "access");
		expect(access?.answer).toContain("open to everyone");
		const copy = JSON.stringify([
			LANDING_METADATA_DESCRIPTION,
			LANDING_HERO,
			LANDING_FAQ,
			LANDING_CLOSING,
		]).toLowerCase();
		for (const retired of ["waitlist", "early access", "invite code"]) {
			expect(copy).not.toContain(retired);
		}
	});

	test("the top row opens on a movie, between a show and a game", () => {
		const cards = LANDING_TOP_CARDS.items;
		const start = cards.findIndex(
			(card) => card.id === LANDING_TOP_CARDS.startId,
		);
		expect(cards.slice(start - 1, start + 2).map((card) => card.kind)).toEqual([
			"Show",
			"Movie",
			"Game",
		]);
	});

	test("anime and games appear in every section with examples", () => {
		const kinds = new Set<string>(LANDING_TOP_CARDS.items.map((c) => c.kind));
		const wall = new Set<string>(LANDING_WALL.rows.flat().map((c) => c.label));
		const log = new Set<string>(LANDING_LOG.examples.map((e) => e.label));
		for (const kind of ["Movie", "Show", "Anime", "Game"]) {
			expect(kinds.has(kind)).toBe(true);
			expect(wall.has(kind)).toBe(true);
			expect(log.has(kind)).toBe(true);
		}
	});

	test("no list mixes games with movies and shows, as in the app", () => {
		for (const list of LANDING_BENTO.lists) {
			expect(new Set(list.items.map((item) => item.kind)).size).toBe(1);
			expect(list.metaLine).toStartWith(`${list.items.length} `);
		}
	});

	test("closing heading is spelled correctly", () => {
		expect(LANDING_CLOSING.headingLines.join(" ")).toBe(
			"Start with one you love",
		);
	});
});
