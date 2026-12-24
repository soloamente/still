import {
	MOVIE_DETAIL_SECTION,
	type MovieDetailSectionNavItem,
} from "@/lib/movie-detail-sections";

/** Scroll anchors on the game Info tab. */
export const GAME_DETAIL_SECTION = {
	media: "game-section-media",
	screenshots: "game-section-screenshots",
	cast: "game-section-cast",
	platforms: "game-section-platforms",
	critics: "game-section-critics",
	awards: "game-section-awards",
	series: "game-section-series",
	similar: "game-section-similar",
	details: "game-section-details",
} as const;

/** Right-rail menu, in page order. Sections load late, so all but the first are optional. */
export const GAME_DETAIL_SECTION_NAV: MovieDetailSectionNavItem[] = [
	{ id: MOVIE_DETAIL_SECTION.about, label: "Info" },
	{ id: GAME_DETAIL_SECTION.media, label: "Videos", optional: true },
	{ id: GAME_DETAIL_SECTION.screenshots, label: "Screenshots", optional: true },
	{ id: GAME_DETAIL_SECTION.cast, label: "Cast", optional: true },
	{ id: GAME_DETAIL_SECTION.platforms, label: "Platforms", optional: true },
	{ id: GAME_DETAIL_SECTION.critics, label: "Critics", optional: true },
	{ id: GAME_DETAIL_SECTION.awards, label: "Awards", optional: true },
	{ id: GAME_DETAIL_SECTION.series, label: "Series", optional: true },
	{ id: GAME_DETAIL_SECTION.similar, label: "Similar", optional: true },
	{ id: GAME_DETAIL_SECTION.details, label: "Details", optional: true },
];

export type GameDetailTab = "about" | "buy" | "community" | "achievements";

/** `?tab=` → tab. Unknown values, and Achievements off Steam, open Info. */
export function parseGameDetailTab(
	raw: string | string[] | undefined,
	hasAchievements: boolean,
): GameDetailTab {
	if (raw === "buy" || raw === "community") return raw;
	return raw === "achievements" && hasAchievements ? raw : "about";
}
