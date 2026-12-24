import type { LandingShelfItem } from "@/app/_marketing/landing-content";

type Poster = Extract<LandingShelfItem, { kind: "tmdb" }>;

const poster = (tmdbId: number, title: string, posterPath: string): Poster => ({
	kind: "tmdb",
	tmdbId,
	title,
	posterPath,
});

/** The six movies of the real Ghibli magic challenge. */
export const CHALLENGE_EXAMPLE = {
	title: "Ghibli magic",
	seen: 4,
	items: [
		poster(129, "Spirited Away", "/jUo8cNmU400WtZiJss45HNXlQ2e.jpg"),
		poster(8392, "My Neighbor Totoro", "/rtGDOeG9LzoerkDGZF9dnVeLppL.jpg"),
		poster(4935, "Howl's Moving Castle", "/13kOl2v0nD2OLbVSHnHk8GUFEhO.jpg"),
		poster(
			16859,
			"Kiki's Delivery Service",
			"/Aufa4YdZIv4AXpR9rznwVA5SEfd.jpg",
		),
		poster(12429, "Ponyo", "/yp8vEZflGynlEylxEesbYasc06i.jpg"),
		poster(15370, "The Cat Returns", "/pqyY7IEWkCWNZ7EuRStQaJITEta.jpg"),
	],
};

/** The numbers a year in review shows, for a made-up person. */
export const YEAR_EXAMPLE = {
	stats: [
		{ label: "Diary logs", value: "148" },
		{ label: "Average rating", value: "7.6" },
		{ label: "Longest streak", value: "19 days" },
		{ label: "Busiest month", value: "October" },
	],
	picks: [
		poster(496243, "Parasite", "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg"),
		poster(693134, "Dune: Part Two", "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg"),
		poster(94605, "Arcane", "/87C0wecB8bHb1PsrKBI4kJiEkgV.jpg"),
	],
};

const WEEKS = 30;
const DAYS_IN_WEEK = 7;

/**
 * An example diary: busier on weekends, with quiet weeks. Worked out from the
 * position alone, so server and browser always draw the same one.
 */
export const HEATMAP_EXAMPLE = Array.from({ length: WEEKS }, (_, week) => ({
	week,
	days: Array.from({ length: DAYS_IN_WEEK }, (_, day) => {
		const noise =
			Math.abs(Math.sin(week * 12.9898 + day * 78.233) * 43758.5) % 1;
		const weekend = day >= 5 ? 0.3 : 0;
		const season = 0.18 * Math.sin(week / 4);
		const level = Math.floor((noise * 0.75 + weekend + season) * 4.6 - 0.7);
		return { day, level: Math.min(4, Math.max(0, level)) };
	}),
}));
