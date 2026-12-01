import { cn } from "@still/ui/lib/utils";

export type CataloguePosterHoverStacking = "catalogue" | "sheet";

/**
 * Room for avatar-group lift (~4px) + 1.05 scale on every side.
 * Put this on the overflow-x scroller or lobby grid — never combine
 * `overflow-x: auto` onto `.t-avatar-group` itself (computes overflow-y and shears).
 */
export const CATALOGUE_POSTER_HOVER_LIFT_GUTTER_CLASSNAME =
	"mt-[-0.75rem] -mx-1.5 px-1.5 pt-3 pb-2";

/** Extra vertical room for ⌘K chip rails — pairs with `overflow-y-visible` on the scroller. */
export const SEARCH_DIALOG_RAIL_COMB_HOVER_GUTTER_CLASSNAME =
	"mt-[-0.5rem] pt-2.5 pb-1.5";

/** Horizontal poster rail scroller — sibling of `CataloguePosterGroup`, not the same node. */
export const CATALOGUE_HORIZONTAL_POSTER_RAIL_SCROLL_CLASSNAME = cn(
	"scrollbar-none overflow-x-auto overscroll-x-contain pb-1",
	"[-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
	CATALOGUE_POSTER_HOVER_LIFT_GUTTER_CLASSNAME,
);

/**
 * Same as {@link CATALOGUE_HORIZONTAL_POSTER_RAIL_SCROLL_CLASSNAME} but **no trailing inset**:
 * the poster strip can sit flush to the card edge (split `/home` Continue watching). Keeps only the
 * leading `-ml/pl` pair from the hover gutter so lift/scale still has room on the left.
 */
export const CATALOGUE_HORIZONTAL_POSTER_RAIL_SCROLL_FLUSH_RIGHT_CLASSNAME = cn(
	"scrollbar-none overflow-x-auto overscroll-x-contain pb-1",
	"[-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
	"mt-[-0.75rem] mr-0 -ml-1.5 pt-3 pr-0 pb-2 pl-1.5",
);

/**
 * Continue-watching rail — flush **left and right** (no horizontal hover gutter) so the first
 * tile aligns with the heading when scrolled; edge fades mask clipped posters instead.
 * Keeps vertical nudge for poster lift (`pt`/`pb`).
 */
export const CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME = cn(
	"scrollbar-none overflow-x-auto overscroll-x-contain pb-1",
	"[-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
	"mt-[-0.75rem] mr-0 ml-0 min-w-0 pt-3 pr-0 pb-2 pl-0",
);

/**
 * Poster gallery hover shell — transitions.dev `.t-avatar` lift/scale instead of
 * the old card-tinted box-shadow. Pair with `CataloguePosterGroup` (`t-avatar-group`).
 */
export function cataloguePosterHoverShellClassName(
	hoverStacking: CataloguePosterHoverStacking = "catalogue",
	options?: { avatarGroupItem?: boolean },
): string {
	const avatarGroupItem = options?.avatarGroupItem ?? true;
	const elevationHoverZ =
		hoverStacking === "sheet"
			? "focus-within:z-[1] [@media(hover:hover)]:hover:z-[1]"
			: "focus-within:z-[100] [@media(hover:hover)]:hover:z-[100]";

	return cn(
		avatarGroupItem && "t-avatar",
		"group relative z-0 block w-full min-w-0 overflow-visible transition-[z-index] duration-200 ease-out",
		elevationHoverZ,
	);
}
