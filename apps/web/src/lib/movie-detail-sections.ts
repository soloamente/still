/** Stable anchor ids for the film detail scroll legend (`MovieDetailSectionNav`). */
export const MOVIE_DETAIL_SECTION = {
	about: "movie-section-about",
	cast: "movie-section-cast",
	/** Cast the viewer has seen before — signed in, and only when there are any. */
	faces: "movie-section-faces",
	awards: "movie-section-awards",
	videos: "movie-section-videos",
	/** Budget, box office, languages, networks and links. */
	details: "movie-section-details",
	/** Franchise watch order — rendered client-side only when the title has one. */
	watchOrder: "movie-section-watch-order",
	posters: "movie-section-posters",
	stills: "movie-section-stills",
	/** Streaming tab body — heading target when About hero (page `<h1>`) is unmounted. */
	streaming: "movie-section-streaming",
	reviews: "movie-section-reviews",
	lists: "movie-section-lists",
	related: "movie-section-related",
} as const;

export type MovieDetailSectionId =
	(typeof MOVIE_DETAIL_SECTION)[keyof typeof MOVIE_DETAIL_SECTION];

export type MovieDetailSectionNavItem = {
	/** DOM `id` on the scroll target — film and list detail share `MovieDetailSectionNav`. */
	id: string;
	label: string;
	/**
	 * Client-loaded section that may never mount — the legend lists it only
	 * while its element is in the DOM (see `announceMovieDetailSectionsChanged`).
	 */
	optional?: boolean;
};

/** Window event an optional section fires after it mounts or unmounts. */
export const MOVIE_DETAIL_SECTIONS_CHANGED_EVENT =
	"still:movie-detail-sections-changed";

export function announceMovieDetailSectionsChanged(): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new Event(MOVIE_DETAIL_SECTIONS_CHANGED_EVENT));
}

/** Offset so `scrollIntoView` clears the sticky film header. */
export const MOVIE_DETAIL_SECTION_SCROLL_MARGIN_CLASS =
	"scroll-mt-[calc(3.5rem+env(safe-area-inset-top,0px))]";

/**
 * Symmetric horizontal inset on `xl+` so body sections stay viewport-centered while
 * the fixed right-rail legend sits in the gutter (never `pr-*` alone — that shifts content left).
 */
export const MOVIE_DETAIL_SECTION_NAV_GUTTER_CLASS = "xl:px-28 2xl:px-32";

/**
 * About-tab column — stay viewport-centered inside the detail card (matches the hero's
 * `mx-auto` lane). `w-full` keeps flex children from outgrowing the article content box
 * when the section-nav gutter is active; cast arc bleed handles edge extension instead
 * of breaking max-width past `100vw`.
 */
export const MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME =
	"mx-auto w-full max-w-7xl space-y-12 px-2.5 pt-8 pb-10 sm:px-4 sm:pt-10 md:px-5 md:pt-12";

/** Nav labels for the fixed right-rail legend (order matches scroll depth). */
export function buildMovieDetailSectionNavItems({
	hasCast,
	hasAwards,
	hasPosters = false,
	hasStills = false,
	hasVideos = false,
	hasDetails = false,
}: {
	hasCast: boolean;
	hasAwards: boolean;
	/** ≥2 TMDb posters → Posters gallery section. */
	hasPosters?: boolean;
	hasStills?: boolean;
	hasVideos?: boolean;
	hasDetails?: boolean;
}): MovieDetailSectionNavItem[] {
	const items: MovieDetailSectionNavItem[] = [
		{ id: MOVIE_DETAIL_SECTION.about, label: "About" },
	];
	if (hasCast) {
		items.push({ id: MOVIE_DETAIL_SECTION.cast, label: "Cast" });
		items.push({
			id: MOVIE_DETAIL_SECTION.faces,
			label: "Faces you know",
			optional: true,
		});
	}
	if (hasAwards) {
		items.push({ id: MOVIE_DETAIL_SECTION.awards, label: "Awards" });
	}
	// Watch order loads client-side; the legend skips it when the section never mounts.
	items.push({
		id: MOVIE_DETAIL_SECTION.watchOrder,
		label: "Watch order",
		optional: true,
	});
	if (hasVideos) {
		items.push({ id: MOVIE_DETAIL_SECTION.videos, label: "Videos" });
	}
	if (hasPosters) {
		items.push({ id: MOVIE_DETAIL_SECTION.posters, label: "Posters" });
	}
	if (hasStills) {
		items.push({ id: MOVIE_DETAIL_SECTION.stills, label: "Stills" });
	}
	if (hasDetails) {
		items.push({ id: MOVIE_DETAIL_SECTION.details, label: "Details" });
	}
	// Community (reviews/lists) lives on the top-level Community tab — not an About scroll target.
	items.push({ id: MOVIE_DETAIL_SECTION.related, label: "Related" });
	return items;
}
