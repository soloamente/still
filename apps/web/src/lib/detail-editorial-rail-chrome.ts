import { cn } from "@still/ui/lib/utils";

/**
 * Editorial detail rails (reviews, stills) — horizontal edge softening.
 * A mask (not a colored scrim) so the edges fade into whatever is behind the
 * rail — the plain card or the title-tinted detail page — with an eased stop
 * so no hard step shows. Mobile uses a short fade so centered slides stay
 * fully readable (~390px viewports).
 */
export const DETAIL_EDITORIAL_RAIL_X_FADE_CLASS = cn(
	"[mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(1.75rem*0.45),black_1.75rem,black_calc(100%-1.75rem),rgb(0_0_0/0.35)_calc(100%-1.75rem*0.45),transparent_100%)]",
	"[-webkit-mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(1.75rem*0.45),black_1.75rem,black_calc(100%-1.75rem),rgb(0_0_0/0.35)_calc(100%-1.75rem*0.45),transparent_100%)]",
	"sm:[mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(5rem*0.45),black_5rem,black_calc(100%-5rem),rgb(0_0_0/0.35)_calc(100%-5rem*0.45),transparent_100%)]",
	"sm:[-webkit-mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(5rem*0.45),black_5rem,black_calc(100%-5rem),rgb(0_0_0/0.35)_calc(100%-5rem*0.45),transparent_100%)]",
	"md:[mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(10rem*0.45),black_10rem,black_calc(100%-10rem),rgb(0_0_0/0.35)_calc(100%-10rem*0.45),transparent_100%)]",
	"md:[-webkit-mask-image:linear-gradient(to_right,transparent_0,rgb(0_0_0/0.35)_calc(10rem*0.45),black_10rem,black_calc(100%-10rem),rgb(0_0_0/0.35)_calc(100%-10rem*0.45),transparent_100%)]",
);

/** Shared @container rail layout — slide + spacer widths must use the same cqw basis. */
export const DETAIL_EDITORIAL_REVIEW_SLIDE_WIDTH_CLASS = "w-[min(36rem,92cqw)]";

export const DETAIL_EDITORIAL_REVIEW_RAIL_EDGE_SPACER_CLASS =
	"w-[max(0px,calc((100cqw-min(36rem,92cqw))/2))]";

/** Tighter on mobile so snaps sit closer and need less finger travel. */
export const DETAIL_EDITORIAL_REVIEW_SLIDE_GAP_CLASS =
	"ml-6 sm:ml-28 md:ml-36 lg:ml-40";

/**
 * Full-width stills rail: one large centered frame with the neighbours peeking
 * in at the page edges (not a narrow card with wide gaps).
 */
export const DETAIL_EDITORIAL_STILL_SLIDE_WIDTH_CLASS =
	"w-[min(80rem,88cqw)] md:w-[min(80rem,70cqw)]";

/** Portrait / poster stills — narrower card so 2:3 frames match headshot/poster tags. */
export const DETAIL_EDITORIAL_STILL_PORTRAIT_SLIDE_WIDTH_CLASS =
	"w-[min(20rem,70cqw)]";

export const DETAIL_EDITORIAL_STILL_RAIL_EDGE_SPACER_CLASS =
	"w-[max(0px,calc((100cqw-min(80rem,88cqw))/2))] md:w-[max(0px,calc((100cqw-min(80rem,70cqw))/2))]";

/** Edge pad when the end slide is a portrait card — matches portrait slide width. */
export const DETAIL_EDITORIAL_STILL_PORTRAIT_RAIL_EDGE_SPACER_CLASS =
	"w-[max(0px,calc((100cqw-min(20rem,70cqw))/2))]";

export const DETAIL_EDITORIAL_STILL_SLIDE_GAP_CLASS = "ml-2 sm:ml-3";

/** Rail scrollport — `@container` parent for cqw slide math above. */
export const DETAIL_EDITORIAL_RAIL_SCROLLPORT_CLASS = cn(
	"@container flex min-w-0 cursor-grab touch-pan-x overflow-x-auto overscroll-x-contain",
	"snap-x snap-mandatory",
	"scrollbar-none select-none items-center [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
);

export const DETAIL_EDITORIAL_RAIL_SLIDE_SNAP_CLASS = "snap-center snap-always";
