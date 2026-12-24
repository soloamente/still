/**
 * Link Previews manifest shapes (`apps/web/og-images.json`).
 * Shared by the dev-only tool, its endpoints and the metadata helper — no DOM or Node APIs.
 */

export type LinkPreviewTheme = "light" | "dark";
export type LinkPreviewLayout = "type-only" | "type-and-image" | "image-only";

export interface LinkPreviewFocus {
	x: number;
	y: number;
}

export interface LinkPreviewSingleSource {
	src: string;
	focus: LinkPreviewFocus;
	zoom?: number;
}

export interface LinkPreviewSheetSource {
	sheet: string[];
	columns: number;
}

export type LinkPreviewImage =
	| LinkPreviewSingleSource
	| LinkPreviewSheetSource
	| null;

export interface LinkPreviewVideo {
	src: string;
	type: "video/mp4";
	width: number;
	height: number;
	version?: string;
}

export interface LinkPreviewEntry {
	id: string;
	path: string;
	title: string;
	group: string;
	theme: LinkPreviewTheme;
	image: LinkPreviewImage;
	alt?: string;
	/** Top-left label for this page; falls back to `system.label`, then `system.domain`. */
	label?: string;
	layout?: LinkPreviewLayout;
	version: string | null;
	savedHash: string | null;
	video?: LinkPreviewVideo;
}

export interface LinkPreviewThemeColors {
	background: string;
	ink: string;
	label: string;
}

export interface LinkPreviewSystem {
	template: string;
	color?: string;
	domain: string;
	/** Default top-left label, e.g. `Sense`. */
	label?: string;
	font: {
		family: string;
		titleWeight: number;
		labelWeight: number;
		/** CSS `font-variation-settings` for variable fonts, e.g. `"ROND" 80`. */
		variationSettings?: string;
	};
	colors: {
		light: LinkPreviewThemeColors;
		dark: LinkPreviewThemeColors;
		panel: string;
	};
	margin: number;
	textBottom: number;
	panelGap: number;
	panelWidth: number;
	labelSize: number;
	labelLineHeight: number;
	labelGap: number;
	lineHeight: number;
	titleSize: { min: number; max: number };
	maxLines: number;
}

export interface LinkPreviewManifest {
	system: LinkPreviewSystem;
	entries: LinkPreviewEntry[];
}

/** One image the picker can offer. */
export interface LinkPreviewSourceOption {
	src: string;
	label: string;
	folder: string;
}

export const LINK_PREVIEW_FRAME_WIDTH = 1200;
export const LINK_PREVIEW_FRAME_HEIGHT = 630;
export const LINK_PREVIEW_CAPTURE_WIDTH = 2400;
export const LINK_PREVIEW_CAPTURE_HEIGHT = 1260;

export function isSheetImage(
	image: LinkPreviewImage,
): image is LinkPreviewSheetSource {
	return image !== null && "sheet" in image;
}

export function isSingleImage(
	image: LinkPreviewImage,
): image is LinkPreviewSingleSource {
	return image !== null && "src" in image;
}

/** At most 2400×1260 and within 1% of the frame's 1200:630 shape. */
export function fitsFrame(width: number, height: number): boolean {
	const target = LINK_PREVIEW_FRAME_WIDTH / LINK_PREVIEW_FRAME_HEIGHT;
	return (
		width > 0 &&
		height > 0 &&
		width <= LINK_PREVIEW_CAPTURE_WIDTH &&
		height <= LINK_PREVIEW_CAPTURE_HEIGHT &&
		Math.abs(width / height - target) / target <= 0.01
	);
}

/** A page with no image is Type only whatever its `layout` says. */
export function resolveEntryLayout(entry: LinkPreviewEntry): LinkPreviewLayout {
	if (entry.image === null) return "type-only";
	return entry.layout ?? "type-and-image";
}
