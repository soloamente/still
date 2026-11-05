export type HomeBrowseSurface = "movies" | "tv" | "community";

/** Sticky chrome / film-detail back label for each home browse rail. */
export function homeBrowseSurfaceLabel(surface: HomeBrowseSurface): string {
	if (surface === "tv") return "TV Shows";
	if (surface === "community") return "Community";
	return "Movies";
}

/** Top rail only. `browse=tv` is still the series grid, and the rail stays on Movies. */
export function homeStickyBrowseActive(
	surface: HomeBrowseSurface,
): "movies" | "community" {
	if (surface === "community") return "community";
	return "movies";
}

/** Normalises `?browse=` for the home lobby — shared by RSC, sticky chrome, and sort chips. */
export function parseHomeBrowseSurface(
	raw: string | undefined | null,
): HomeBrowseSurface {
	const s = raw?.trim().toLowerCase() ?? "";
	if (s === "tv" || s === "shows" || s === "television") return "tv";
	if (s === "community" || s === "social") return "community";
	return "movies";
}
