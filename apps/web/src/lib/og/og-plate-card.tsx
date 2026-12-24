/**
 * Catalogue share card for films, series, games and people — the Satori twin of the
 * Link Previews "Plate" look: domain label top-left, title as large as fits bottom-left,
 * artwork full-height on the right. Satori can't measure text, so the title size is
 * estimated from Allo SemiBold glyph widths (slightly conservative).
 */

import type { CSSProperties, ReactNode } from "react";

import type { OgCardColors } from "@/lib/og/og-catalogue-card";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "@/lib/og/og-image-metadata";

const MARGIN = 56;
const TEXT_BOTTOM = 80;
const PANEL_GAP = 48;
/** 2:3 at full height, so posters, covers and portraits are not cropped top/bottom. */
const PANEL_WIDTH = 420;
const LABEL_SIZE = 24;
const LABEL_LINE_HEIGHT = 1.3;
const LABEL_GAP = 48;
const LINE_HEIGHT = 0.9;
const TITLE_MIN = 40;
const TITLE_MAX = 150;
const MAX_LINES = 4;
const TITLE_BOX_HEIGHT =
	OG_IMAGE_HEIGHT -
	MARGIN -
	TEXT_BOTTOM -
	Math.round(LABEL_SIZE * LABEL_LINE_HEIGHT) -
	LABEL_GAP;

/* ---------------------------------------------------------------- title fitting */

const NARROW = new Set("ilIjtfr.,:;'’!|() ".split(""));
const WIDE = new Set("mwMWŒÆ@%".split(""));

/** Approximate advance of `ch` in Allo SemiBold, in em. */
function charWidthEm(ch: string): number {
	if (ch === " ") return 0.26;
	if (NARROW.has(ch)) return 0.32;
	if (WIDE.has(ch)) return 0.9;
	if (ch >= "A" && ch <= "Z") return 0.7;
	if (ch >= "0" && ch <= "9") return 0.62;
	return 0.58;
}

/** Conservative so Satori never wraps more than the estimate. */
const SAFETY = 1.06;

function textWidth(text: string, size: number): number {
	let em = 0;
	for (const ch of text) em += charWidthEm(ch);
	return em * size * SAFETY;
}

/** Greedy word wrap; `null` when a single word is wider than the box. */
function wrapLines(text: string, size: number, width: number): number | null {
	let lines = 0;
	for (const paragraph of text.split("\n")) {
		let line = "";
		lines += 1;
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			if (textWidth(word, size) > width) return null;
			const next = line ? `${line} ${word}` : word;
			if (textWidth(next, size) <= width) {
				line = next;
			} else {
				lines += 1;
				line = word;
			}
		}
	}
	return lines;
}

function fits(text: string, size: number, width: number): number | null {
	const lines = wrapLines(text, size, width);
	if (lines === null || lines > MAX_LINES) return null;
	return lines * size * LINE_HEIGHT <= TITLE_BOX_HEIGHT ? lines : null;
}

export interface OgTitleFit {
	size: number;
	lines: number;
	overflow: boolean;
}

/** Largest size that fits, preferring fewer lines within 10% (same rule as the tool). */
export function fitOgTitle(text: string, width: number): OgTitleFit {
	for (let size = TITLE_MAX; size >= TITLE_MIN; size -= 1) {
		const lines = fits(text, size, width);
		if (lines === null) continue;
		const floor = Math.max(TITLE_MIN, Math.ceil(size * 0.9));
		for (let smaller = size - 1; smaller >= floor; smaller -= 1) {
			const fewer = fits(text, smaller, width);
			if (fewer !== null && fewer < lines) {
				return { size: smaller, lines: fewer, overflow: false };
			}
		}
		return { size, lines, overflow: false };
	}
	return { size: TITLE_MIN, lines: MAX_LINES, overflow: true };
}

/* ---------------------------------------------------------------- card */

export interface OgPlateCardProps {
	/** Top-left label, e.g. `Sense Cinema`. */
	label: string;
	title: string;
	imageUrl: string | null;
	colors: OgCardColors;
	/** The tool swaps in an editable label here (never passed to Satori). */
	renderLabel?: (label: string, style: CSSProperties) => ReactNode;
}

const flex = { display: "flex" as const };

export function OgPlateCard({
	label,
	title,
	imageUrl,
	colors,
	renderLabel,
}: OgPlateCardProps) {
	const hasImage = Boolean(imageUrl);
	const columnWidth = hasImage ? OG_IMAGE_WIDTH - PANEL_WIDTH : OG_IMAGE_WIDTH;
	const paddingRight = hasImage ? PANEL_GAP : MARGIN;
	const titleWidth = columnWidth - MARGIN - paddingRight;
	const fit = fitOgTitle(title, titleWidth);
	const labelStyle: CSSProperties = {
		...flex,
		fontSize: LABEL_SIZE,
		fontWeight: 500,
		lineHeight: LABEL_LINE_HEIGHT,
		color: colors.label,
		whiteSpace: "nowrap",
	};

	return (
		<div
			style={{
				...flex,
				width: OG_IMAGE_WIDTH,
				height: OG_IMAGE_HEIGHT,
				background: colors.background,
				fontFamily: "Allo",
			}}
		>
			<div
				style={{
					...flex,
					flexDirection: "column",
					width: columnWidth,
					height: OG_IMAGE_HEIGHT,
					padding: `${MARGIN}px ${paddingRight}px ${TEXT_BOTTOM}px ${MARGIN}px`,
				}}
			>
				{renderLabel ? (
					renderLabel(label, labelStyle)
				) : (
					<div style={labelStyle}>{label}</div>
				)}
				<div style={{ ...flex, flexGrow: 1 }} />
				<div
					style={{
						...flex,
						width: titleWidth,
						maxHeight: TITLE_BOX_HEIGHT,
						overflow: "hidden",
						fontSize: fit.size,
						fontWeight: 600,
						lineHeight: LINE_HEIGHT,
						color: colors.ink,
					}}
				>
					{title}
				</div>
			</div>
			{imageUrl ? (
				<div
					style={{
						...flex,
						width: PANEL_WIDTH,
						height: OG_IMAGE_HEIGHT,
						background: colors.panel,
					}}
				>
					{/* biome-ignore lint/performance/noImgElement: Satori renders a plain <img> for remote artwork */}
					<img
						alt=""
						src={imageUrl}
						width={PANEL_WIDTH}
						height={OG_IMAGE_HEIGHT}
						style={{
							width: PANEL_WIDTH,
							height: OG_IMAGE_HEIGHT,
							objectFit: "cover",
						}}
					/>
				</div>
			) : null}
		</div>
	);
}
