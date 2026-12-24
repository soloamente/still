/**
 * Link Previews — share image templates (dev-only tool at /link-previews).
 *
 * HOW TO ADD A TEMPLATE
 * 1. Add its name and `uses` to `template-names.ts` (theme / image / color: which controls
 *    the tool shows, and whether the site color counts toward staleness).
 * 2. Write a `Frame` component below from the shared parts (`FrameRoot`, `TextColumn`,
 *    `ImagePanel`), plus `titleBox` and `imageBox`, and add one entry to
 *    `LINK_PREVIEW_TEMPLATES`. It then appears in the tool's Template gallery.
 * 3. Never change an existing template: every saved PNG was drawn by one of them.
 *
 * RULES EVERY TEMPLATE KEEPS
 * - Frame is 1200×630 CSS px, captured at 2× (2400×1260). Values come from `system`.
 * - Inline styles only, no classes: the capture serializes this DOM into an SVG.
 *   Every element spreads `RESET`. Images are plain `<img>` (the capture needs the real
 *   URL), never `next/image` — the one scoped exception to the project's image rule.
 * - The title is drawn through `TextColumn` → `FittedTitle` (fitted with the real font),
 *   and the label through `TextColumn` from `entryLabel(entry, system)`; pass
 *   `renderTitle` / `renderLabel` through so both stay editable in the tool.
 * - Type only when `entry.image` is null — never a placeholder. Handle sheets and both
 *   themes. The text's bottom inset is `system.textBottom`.
 * - Only the site display family is inlined in captures; use no other web font.
 */

import type { ComponentType, CSSProperties, ReactNode } from "react";

import {
	cssFontFamily,
	type TitleBox,
	type TitleFit,
	useTitleFit,
} from "@/lib/link-previews/fit-title";
import {
	LINK_PREVIEW_TEMPLATE_USES,
	type LinkPreviewTemplateName,
	type LinkPreviewTemplateUses,
	resolveTemplateName,
} from "@/lib/link-previews/template-names";
import {
	isSheetImage,
	LINK_PREVIEW_FRAME_HEIGHT,
	LINK_PREVIEW_FRAME_WIDTH,
	type LinkPreviewEntry,
	type LinkPreviewImage,
	type LinkPreviewSystem,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

export interface FrameBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface TitleSlot {
	text: string;
	style: CSSProperties;
	fit: TitleFit | null;
}

export interface LabelSlot {
	text: string;
	style: CSSProperties;
}

/** The page's own label, else the manifest default, else the domain. */
export function entryLabel(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
): string {
	return entry.label ?? system.label ?? system.domain;
}

export interface FrameProps {
	/** The entry as drawn: a Type only page arrives with `image: null`. */
	entry: LinkPreviewEntry;
	system: LinkPreviewSystem;
	resolveSrc: (src: string) => string;
	/** Precomputed fit (capture) — otherwise fitted in an effect. */
	titleFit?: TitleFit | null;
	/** The tool swaps in its editable title here. */
	renderTitle?: (slot: TitleSlot) => ReactNode;
	/** The tool swaps in its editable label here. */
	renderLabel?: (slot: LabelSlot) => ReactNode;
}

export interface LinkPreviewTemplate {
	label: string;
	uses: LinkPreviewTemplateUses;
	titleBox: (entry: LinkPreviewEntry, system: LinkPreviewSystem) => TitleBox;
	imageBox: (
		entry: LinkPreviewEntry,
		system: LinkPreviewSystem,
	) => FrameBox | null;
	Frame: ComponentType<FrameProps>;
}

/* ---------------------------------------------------------------- shared parts */

export const RESET: CSSProperties = {
	boxSizing: "border-box",
	margin: 0,
	padding: 0,
	border: 0,
	minWidth: 0,
	letterSpacing: "normal",
	textTransform: "none",
	textAlign: "left",
	fontStyle: "normal",
};

function labelLine(system: LinkPreviewSystem): number {
	return Math.round(system.labelSize * system.labelLineHeight);
}

/** 630 − margin − textBottom − label line − labelGap (415 with the defaults). */
export function titleBoxHeight(system: LinkPreviewSystem): number {
	return (
		LINK_PREVIEW_FRAME_HEIGHT -
		system.margin -
		system.textBottom -
		labelLine(system) -
		system.labelGap
	);
}

interface FrameRootProps {
	background: string;
	system: LinkPreviewSystem;
	children: ReactNode;
}

export function FrameRoot({ background, system, children }: FrameRootProps) {
	return (
		<div
			data-og-frame=""
			style={{
				...RESET,
				position: "relative",
				display: "flex",
				width: LINK_PREVIEW_FRAME_WIDTH,
				height: LINK_PREVIEW_FRAME_HEIGHT,
				overflow: "hidden",
				background,
				fontFamily: cssFontFamily(system.font.family),
				fontOpticalSizing: "auto",
				fontVariationSettings: system.font.variationSettings ?? "normal",
			}}
		>
			{children}
		</div>
	);
}

interface FittedTitleProps {
	text: string;
	box: TitleBox;
	ink: string;
	system: LinkPreviewSystem;
	titleFit?: TitleFit | null;
	renderTitle?: (slot: TitleSlot) => ReactNode;
}

export function FittedTitle({
	text,
	box,
	ink,
	system,
	titleFit,
	renderTitle,
}: FittedTitleProps) {
	const fit = useTitleFit(text, box, system, titleFit);
	const style: CSSProperties = {
		...RESET,
		display: "block",
		width: box.width,
		fontFamily: cssFontFamily(system.font.family),
		fontOpticalSizing: "auto",
		fontWeight: system.font.titleWeight,
		fontSize: fit?.size ?? system.titleSize.max,
		lineHeight: system.lineHeight,
		color: ink,
		whiteSpace: "pre-wrap",
		overflowWrap: "normal",
		wordBreak: "normal",
		visibility: fit ? "visible" : "hidden",
	};
	if (renderTitle) return <>{renderTitle({ text, style, fit })}</>;
	return (
		<div data-og-title="" style={style}>
			{text}
		</div>
	);
}

interface TextColumnProps {
	width: number;
	paddingRight: number;
	label: string;
	labelColor: string;
	ink: string;
	text: string;
	system: LinkPreviewSystem;
	titleFit?: TitleFit | null;
	renderTitle?: (slot: TitleSlot) => ReactNode;
	renderLabel?: (slot: LabelSlot) => ReactNode;
}

export function TextColumn({
	width,
	paddingRight,
	label,
	labelColor,
	ink,
	text,
	system,
	titleFit,
	renderTitle,
	renderLabel,
}: TextColumnProps) {
	const labelStyle: CSSProperties = {
		...RESET,
		flex: "none",
		fontWeight: system.font.labelWeight,
		fontSize: system.labelSize,
		lineHeight: system.labelLineHeight,
		color: labelColor,
		whiteSpace: "nowrap",
	};
	const box = {
		width: width - system.margin - paddingRight,
		height: titleBoxHeight(system),
	};
	return (
		<div
			style={{
				...RESET,
				position: "relative",
				display: "flex",
				flexDirection: "column",
				flex: "none",
				width,
				height: LINK_PREVIEW_FRAME_HEIGHT,
				padding: `${system.margin}px ${paddingRight}px ${system.textBottom}px ${system.margin}px`,
			}}
		>
			{renderLabel ? (
				renderLabel({ text: label, style: labelStyle })
			) : (
				<div style={labelStyle}>{label}</div>
			)}
			<div style={{ ...RESET, flexGrow: 1 }} />
			<FittedTitle
				text={text}
				box={box}
				ink={ink}
				system={system}
				titleFit={titleFit}
				renderTitle={renderTitle}
			/>
		</div>
	);
}

const IMG_STYLE: CSSProperties = {
	...RESET,
	display: "block",
	maxWidth: "none",
	maxHeight: "none",
	objectFit: "cover",
};

interface ImagePanelProps {
	image: Exclude<LinkPreviewImage, null>;
	width: number;
	height: number;
	background: string;
	resolveSrc: (src: string) => string;
	style?: CSSProperties;
}

export function ImagePanel({
	image,
	width,
	height,
	background,
	resolveSrc,
	style,
}: ImagePanelProps) {
	return (
		<div
			data-og-panel=""
			style={{
				...RESET,
				position: "relative",
				flex: "none",
				width,
				height,
				overflow: "hidden",
				background,
				...style,
			}}
		>
			{isSheetImage(image) ? (
				<SheetTiles
					sheet={image.sheet}
					columns={image.columns}
					width={width}
					height={height}
					resolveSrc={resolveSrc}
				/>
			) : (
				// biome-ignore lint/performance/noImgElement: the capture serializes this DOM and needs the real source URL
				<img
					alt=""
					draggable={false}
					src={resolveSrc(image.src)}
					style={{
						...IMG_STYLE,
						width,
						height,
						objectPosition: `${image.focus.x * 100}% ${image.focus.y * 100}%`,
						transformOrigin: `${image.focus.x * 100}% ${image.focus.y * 100}%`,
						transform:
							image.zoom === undefined || image.zoom === 1
								? "none"
								: `scale(${image.zoom})`,
					}}
				/>
			)}
		</div>
	);
}

interface SheetTilesProps {
	sheet: string[];
	columns: number;
	width: number;
	height: number;
	resolveSrc: (src: string) => string;
}

function SheetTiles({
	sheet,
	columns,
	width,
	height,
	resolveSrc,
}: SheetTilesProps) {
	const cols = Math.max(1, columns);
	const rows = Math.ceil(sheet.length / cols);
	const cw = Math.floor(width / cols);
	const ch = Math.floor(height / rows);
	return (
		<>
			{sheet.map((src, i) => {
				const col = i % cols;
				const row = Math.floor(i / cols);
				return (
					// biome-ignore lint/performance/noImgElement: the capture serializes this DOM and needs the real source URL
					<img
						key={`tile-${col}-${row}`}
						alt=""
						draggable={false}
						src={resolveSrc(src)}
						style={{
							...IMG_STYLE,
							position: "absolute",
							left: col * cw,
							top: row * ch,
							width: col === cols - 1 ? width - cw * (cols - 1) : cw,
							height: row === rows - 1 ? height - ch * (rows - 1) : ch,
						}}
					/>
				);
			})}
		</>
	);
}

/* ---------------------------------------------------------------- color math */

function channels(hex: string): [number, number, number] {
	const n = Number.parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
	const [r, g, b] = channels(hex).map((c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
	const la = luminance(a);
	const lb = luminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mix(ink: string, bg: string, amount: number): string {
	const i = channels(ink);
	const g = channels(bg);
	return `#${i
		.map((c, k) => Math.round(c * amount + g[k] * (1 - amount)))
		.map((c) => c.toString(16).padStart(2, "0"))
		.join("")}`;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function posterColors(system: LinkPreviewSystem): {
	background: string;
	ink: string;
	label: string;
} {
	const background =
		system.color && HEX.test(system.color)
			? system.color.toLowerCase()
			: "#000000";
	const lightInk = system.colors.dark.ink;
	const darkInk = system.colors.light.ink;
	const useLight =
		contrastRatio(lightInk, background) >= contrastRatio(darkInk, background);
	const ink = useLight ? lightInk : darkInk;
	const mixed = mix(ink, background, useLight ? 0.72 : 0.6);
	const label = contrastRatio(mixed, background) >= 4.5 ? mixed : ink;
	return { background, ink, label };
}

/* ---------------------------------------------------------------- templates */

const W = LINK_PREVIEW_FRAME_WIDTH;
const H = LINK_PREVIEW_FRAME_HEIGHT;

function plateTitleBox(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
): TitleBox {
	const height = titleBoxHeight(system);
	return entry.image
		? {
				width: W - system.panelWidth - system.margin - system.panelGap,
				height,
			}
		: { width: W - 2 * system.margin, height };
}

function Plate({
	entry,
	system,
	resolveSrc,
	titleFit,
	renderTitle,
	renderLabel,
}: FrameProps) {
	const colors = system.colors[entry.theme];
	const hasImage = entry.image !== null;
	return (
		<FrameRoot background={colors.background} system={system}>
			<TextColumn
				width={hasImage ? W - system.panelWidth : W}
				paddingRight={hasImage ? system.panelGap : system.margin}
				label={entryLabel(entry, system)}
				labelColor={colors.label}
				ink={colors.ink}
				text={entry.title}
				system={system}
				titleFit={titleFit}
				renderTitle={renderTitle}
				renderLabel={renderLabel}
			/>
			{entry.image ? (
				<ImagePanel
					image={entry.image}
					width={system.panelWidth}
					height={H}
					background={system.colors.panel}
					resolveSrc={resolveSrc}
				/>
			) : null}
		</FrameRoot>
	);
}

function Poster({
	entry,
	system,
	titleFit,
	renderTitle,
	renderLabel,
}: FrameProps) {
	const colors = posterColors(system);
	return (
		<FrameRoot background={colors.background} system={system}>
			<TextColumn
				width={W}
				paddingRight={system.margin}
				label={entryLabel(entry, system)}
				labelColor={colors.label}
				ink={colors.ink}
				text={entry.title}
				system={system}
				titleFit={titleFit}
				renderTitle={renderTitle}
				renderLabel={renderLabel}
			/>
		</FrameRoot>
	);
}

function insetCard(system: LinkPreviewSystem): FrameBox {
	const height = H - 2 * system.margin;
	const width = Math.round((height * system.panelWidth) / H);
	return { x: W - system.margin - width, y: system.margin, width, height };
}

function Inset({
	entry,
	system,
	resolveSrc,
	titleFit,
	renderTitle,
	renderLabel,
}: FrameProps) {
	const colors = system.colors[entry.theme];
	const card = insetCard(system);
	return (
		<FrameRoot background={colors.background} system={system}>
			<TextColumn
				width={entry.image ? card.x : W}
				paddingRight={entry.image ? system.panelGap : system.margin}
				label={entryLabel(entry, system)}
				labelColor={colors.label}
				ink={colors.ink}
				text={entry.title}
				system={system}
				titleFit={titleFit}
				renderTitle={renderTitle}
				renderLabel={renderLabel}
			/>
			{entry.image ? (
				<ImagePanel
					image={entry.image}
					width={card.width}
					height={card.height}
					background={system.colors.panel}
					resolveSrc={resolveSrc}
					style={{
						position: "absolute",
						left: card.x,
						top: card.y,
						borderRadius: 24,
					}}
				/>
			) : null}
		</FrameRoot>
	);
}

export const LINK_PREVIEW_TEMPLATES: Record<
	LinkPreviewTemplateName,
	LinkPreviewTemplate
> = {
	plate: {
		label: "Plate",
		uses: LINK_PREVIEW_TEMPLATE_USES.plate,
		titleBox: plateTitleBox,
		imageBox: (entry, system) =>
			entry.image
				? {
						x: W - system.panelWidth,
						y: 0,
						width: system.panelWidth,
						height: H,
					}
				: null,
		Frame: Plate,
	},
	poster: {
		label: "Poster",
		uses: LINK_PREVIEW_TEMPLATE_USES.poster,
		titleBox: (_entry, system) => ({
			width: W - 2 * system.margin,
			height: titleBoxHeight(system),
		}),
		imageBox: () => null,
		Frame: Poster,
	},
	inset: {
		label: "Inset",
		uses: LINK_PREVIEW_TEMPLATE_USES.inset,
		titleBox: (entry, system) => {
			const height = titleBoxHeight(system);
			return entry.image
				? {
						width: insetCard(system).x - system.margin - system.panelGap,
						height,
					}
				: { width: W - 2 * system.margin, height };
		},
		imageBox: (entry, system) => (entry.image ? insetCard(system) : null),
		Frame: Inset,
	},
};

export function getLinkPreviewTemplate(name: unknown): LinkPreviewTemplate {
	return LINK_PREVIEW_TEMPLATES[resolveTemplateName(name)];
}

/* ---------------------------------------------------------------- layouts */

/** The entry a template draws: Type only (or a template without images) gets no image. */
export function drawnEntry(
	entry: LinkPreviewEntry,
	templateName: string,
): LinkPreviewEntry {
	const layout = resolveEntryLayout(entry);
	const usesImage = getLinkPreviewTemplate(templateName).uses.image;
	if (layout === "type-only" || (layout === "type-and-image" && !usesImage)) {
		return { ...entry, image: null };
	}
	return entry;
}

const FULL_FRAME: FrameBox = { x: 0, y: 0, width: W, height: H };

export function frameImageBox(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
): FrameBox | null {
	if (resolveEntryLayout(entry) === "image-only") return FULL_FRAME;
	const drawn = drawnEntry(entry, system.template);
	return getLinkPreviewTemplate(system.template).imageBox(drawn, system);
}

export function frameTitleBox(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
): TitleBox | null {
	if (resolveEntryLayout(entry) === "image-only") return null;
	const drawn = drawnEntry(entry, system.template);
	return getLinkPreviewTemplate(system.template).titleBox(drawn, system);
}

/** Draws a page under `system.template`, or the whole-frame image for Image only. */
export function LinkPreviewFrame(props: FrameProps) {
	const { entry, system, resolveSrc } = props;
	if (resolveEntryLayout(entry) === "image-only" && entry.image) {
		return (
			<FrameRoot background={system.colors.panel} system={system}>
				<ImagePanel
					image={entry.image}
					width={W}
					height={H}
					background={system.colors.panel}
					resolveSrc={resolveSrc}
				/>
			</FrameRoot>
		);
	}
	const { Frame } = getLinkPreviewTemplate(system.template);
	return <Frame {...props} entry={drawnEntry(entry, system.template)} />;
}
