import { describe, expect, test } from "bun:test";

process.env.NEXT_PUBLIC_SERVER_URL ??= "http://localhost:3000";
const {
	letterboxdSlugQueries,
	pastedLinkMatchSubtitle,
	pastedLinkMatchToken,
	pickLetterboxdFilm,
} = await import("@/lib/pasted-link-match");

const film = (id: number, title: string, date: string, original?: string) => ({
	id,
	title,
	original_title: original,
	release_date: date,
	poster_url: null,
});

describe("Letterboxd names", () => {
	test("tries a trailing year as a year first, then as part of the title", () => {
		expect(letterboxdSlugQueries("dune-2021")).toEqual([
			{ titleSlug: "dune", year: "2021" },
			{ titleSlug: "dune-2021", year: null },
		]);
		expect(letterboxdSlugQueries("1917")).toEqual([
			{ titleSlug: "1917", year: null },
		]);
	});

	test("matches the exact film and never the nearest one", () => {
		const rows = [
			film(1, "Dune", "1984-12-14"),
			film(2, "Dune", "2021-09-15"),
			film(3, "Dune: Part Two", "2024-02-27"),
		];
		const pick = (titleSlug: string, year: string | null = null) =>
			pickLetterboxdFilm(rows, { titleSlug, year })?.tmdbId ?? null;
		expect(pick("dune", "2021")).toBe(2);
		expect(pick("dune-part-two")).toBe(3);
		expect(pick("dune", "1999")).toBeNull();
		expect(pick("dun")).toBeNull();
	});

	test("matches through accents, apostrophes and a translated title", () => {
		expect(
			pickLetterboxdFilm(
				[film(4, "O Labirinto do Fauno", "2006-10-10", "Pan's Labyrinth")],
				{ titleSlug: "pans-labyrinth", year: null },
			)?.label,
		).toBe("O Labirinto do Fauno");
		expect(
			pickLetterboxdFilm([film(5, "Amélie", "2001-04-25")], {
				titleSlug: "amelie",
				year: null,
			})?.year,
		).toBe("2001");
	});
});

test("writes the tag a review already knows how to store", () => {
	const base = { tmdbId: 7, imageUrl: null };
	expect(
		pastedLinkMatchToken({ ...base, kind: "tv", label: "[Rec]", year: "2007" }),
	).toBe("#[Rec](/tv/7)");
	expect(
		pastedLinkMatchToken({ ...base, kind: "person", label: "Ada", year: null }),
	).toBe("@[Ada](/people/7)");
	expect(
		pastedLinkMatchSubtitle({
			...base,
			kind: "movie",
			label: "A",
			year: "2024",
		}),
	).toBe("Film · 2024");
});
