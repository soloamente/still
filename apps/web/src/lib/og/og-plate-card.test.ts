import { describe, expect, test } from "bun:test";

import {
	catalogueLabel,
	parseCatalogueConfig,
} from "@/lib/og/og-catalogue-card";
import { personRole } from "@/lib/og/og-person-role";
import { fitOgTitle } from "@/lib/og/og-plate-card";

/** Title width beside the poster panel: 1200 − 420 − 56 − 48. */
const WIDTH = 676;

describe("fitOgTitle", () => {
	test("a short title gets the largest size", () => {
		expect(fitOgTitle("Heat", WIDTH)).toEqual({
			size: 150,
			lines: 1,
			overflow: false,
		});
	});

	test("a long title shrinks but still fits in at most 4 lines", () => {
		const fit = fitOgTitle(
			"Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb",
			WIDTH,
		);
		expect(fit.overflow).toBe(false);
		expect(fit.lines).toBeLessThanOrEqual(4);
		expect(fit.size).toBeLessThan(150);
		expect(fit.size).toBeGreaterThanOrEqual(40);
	});

	test("an unbreakable word wider than the box at 40px overflows", () => {
		expect(fitOgTitle("W".repeat(40), WIDTH).overflow).toBe(true);
	});
});

describe("personRole", () => {
	test("maps TMDb departments to readable roles", () => {
		expect(personRole("Directing")).toBe("Director");
		expect(personRole("Acting")).toBe("Actor");
		expect(personRole("Sound")).toBe("Composer");
	});

	test("passes unknown departments through and drops empty ones", () => {
		expect(personRole("Lighting")).toBe("Lighting");
		expect(personRole(null)).toBeNull();
	});
});

describe("catalogueLabel", () => {
	const config = {
		theme: "dark" as const,
		showDetail: false,
		labels: {
			movie: "Sense Cinema",
			tv: "Sense TV",
			game: "Sense Game",
			person: "Sense People",
		},
	};

	test("is the category label by default", () => {
		expect(catalogueLabel({ kind: "game", detail: "1987" }, config)).toBe(
			"Sense Game",
		);
	});

	test("appends the year or role when showDetail is on", () => {
		expect(
			catalogueLabel(
				{ kind: "movie", detail: "2010" },
				{ ...config, showDetail: true },
			),
		).toBe("Sense Cinema  ·  2010");
		expect(
			catalogueLabel(
				{ kind: "tv", detail: null },
				{ ...config, showDetail: true },
			),
		).toBe("Sense TV");
	});
});

describe("parseCatalogueConfig", () => {
	test("accepts and trims valid settings", () => {
		const parsed = parseCatalogueConfig({
			theme: "light",
			showDetail: true,
			labels: { movie: " Cinema ", tv: "TV", game: "Game", person: "People" },
		});
		expect(parsed).toEqual({
			theme: "light",
			showDetail: true,
			labels: { movie: "Cinema", tv: "TV", game: "Game", person: "People" },
		});
	});

	test("refuses an empty label or an unknown theme", () => {
		const labels = { movie: "A", tv: "B", game: "", person: "D" };
		expect(
			typeof parseCatalogueConfig({ theme: "dark", showDetail: false, labels }),
		).toBe("string");
		expect(
			typeof parseCatalogueConfig({
				theme: "blue",
				showDetail: false,
				labels: {},
			}),
		).toBe("string");
	});
});
