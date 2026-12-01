/**
 * Values behind the sheet backdrop, ported from vaunblu/lab `sheet-backdrop`
 * (https://github.com/vaunblu/lab/tree/main/src/app/sheet-backdrop).
 *
 * Instead of a flat black dim, the page behind a sheet gets a progressive blur
 * (stacked backdrop-filter layers, each stronger one masked to a shorter band
 * from the bottom) plus a wash in the page's own colour, heaviest at the sheet.
 */

/** Progressive blur: each step is masked to `reach`% of the viewport from the bottom. */
export const SHEET_BACKDROP_BLUR_STEPS = [
	{ blur: 2, reach: 100 },
	{ blur: 4, reach: 75 },
	{ blur: 8, reach: 50 },
	{ blur: 16, reach: 30 },
] as const;

/**
 * Page-coloured wash on top of the blur. Upstream uses paper (rgb 250 250 249);
 * here it follows the theme canvas so it works on every palette.
 */
export const SHEET_BACKDROP_GRADIENT =
	"linear-gradient(to top, color-mix(in oklab, var(--background) 92%, transparent) 0%, color-mix(in oklab, var(--background) 60%, transparent) 45%, color-mix(in oklab, var(--background) 15%, transparent) 100%)";

export function sheetBackdropBlurMask(reach: number): string {
	return `linear-gradient(to top, black ${reach * 0.6}%, transparent ${reach}%)`;
}
