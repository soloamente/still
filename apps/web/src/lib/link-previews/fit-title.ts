"use client";

/**
 * Fits a share-image title to its box with the real font, in the browser.
 * Steps the size down 1px from `titleSize.max`, then prefers fewer lines within 10%.
 */

import { useEffect, useState } from "react";

import type { LinkPreviewSystem } from "@/lib/link-previews/types";

export interface TitleBox {
	width: number;
	height: number;
}

export interface TitleFit {
	size: number;
	lines: number;
	overflow: boolean;
}

/** Quote each family name; keep generic keywords bare. */
export function cssFontFamily(family: string): string {
	const generics = new Set([
		"serif",
		"sans-serif",
		"monospace",
		"cursive",
		"fantasy",
		"system-ui",
		"ui-sans-serif",
		"ui-serif",
		"ui-monospace",
		"ui-rounded",
	]);
	return family
		.split(",")
		.map((part) => part.trim().replace(/^["']|["']$/g, ""))
		.filter(Boolean)
		.map((name) => (generics.has(name) ? name : `"${name}"`))
		.join(", ");
}

const fitCache = new Map<string, TitleFit>();
let fontsReady: Promise<void> | null = null;

/** Load the title and label weights, then wait for every font. Clears the fit cache. */
export function ensureLinkPreviewFonts(
	system: LinkPreviewSystem,
): Promise<void> {
	if (!fontsReady) {
		const family = cssFontFamily(system.font.family);
		fontsReady = Promise.all([
			document.fonts.load(`${system.font.titleWeight} 150px ${family}`),
			document.fonts.load(`${system.font.labelWeight} 24px ${family}`),
		])
			.then(() => document.fonts.ready)
			.then(() => {
				fitCache.clear();
			});
	}
	return fontsReady;
}

let probe: HTMLDivElement | null = null;

function getProbe(): HTMLDivElement {
	if (probe?.isConnected) return probe;
	probe = document.createElement("div");
	probe.setAttribute("aria-hidden", "true");
	Object.assign(probe.style, {
		position: "fixed",
		left: "-20000px",
		top: "0",
		visibility: "hidden",
		pointerEvents: "none",
		boxSizing: "border-box",
		margin: "0",
		padding: "0",
		border: "0",
		letterSpacing: "normal",
		textTransform: "none",
		fontStyle: "normal",
		fontOpticalSizing: "auto",
		whiteSpace: "pre-wrap",
		overflowWrap: "normal",
		wordBreak: "normal",
	});
	document.body.appendChild(probe);
	return probe;
}

function measureAt(
	el: HTMLDivElement,
	size: number,
	box: TitleBox,
	system: LinkPreviewSystem,
): { fits: boolean; lines: number } {
	el.style.fontSize = `${size}px`;
	const tooWide = el.scrollWidth > el.clientWidth + 0.5;
	const height = el.getBoundingClientRect().height;
	const lines = Math.max(1, Math.round(height / (size * system.lineHeight)));
	const fits =
		!tooWide && lines <= system.maxLines && height <= box.height + 0.5;
	return { fits, lines };
}

/** Synchronous fit — call after fonts are ready for the real metrics. */
export function measureTitleFit(
	text: string,
	box: TitleBox,
	system: LinkPreviewSystem,
): TitleFit {
	const family = cssFontFamily(system.font.family);
	const key = [
		family,
		system.font.titleWeight,
		system.font.variationSettings ?? "normal",
		box.width,
		box.height,
		text,
	].join("|");
	const cached = fitCache.get(key);
	if (cached) return cached;

	const el = getProbe();
	el.style.fontFamily = family;
	el.style.fontVariationSettings = system.font.variationSettings ?? "normal";
	el.style.fontWeight = String(system.font.titleWeight);
	el.style.lineHeight = String(system.lineHeight);
	el.style.width = `${box.width}px`;
	el.textContent = text.length > 0 ? text : " ";

	const { min, max } = system.titleSize;
	let fit: TitleFit = { size: min, lines: 1, overflow: true };
	for (let size = max; size >= min; size -= 1) {
		const result = measureAt(el, size, box, system);
		if (result.fits) {
			fit = { size, lines: result.lines, overflow: false };
			break;
		}
	}
	if (!fit.overflow) {
		const floor = Math.max(min, Math.ceil(0.9 * fit.size));
		for (let size = fit.size - 1; size >= floor; size -= 1) {
			const result = measureAt(el, size, box, system);
			if (result.fits && result.lines < fit.lines) {
				fit = { size, lines: result.lines, overflow: false };
				break;
			}
		}
	} else {
		fit = {
			size: min,
			lines: measureAt(el, min, box, system).lines,
			overflow: true,
		};
	}
	fitCache.set(key, fit);
	return fit;
}

/** Fonts first, then fit. */
export async function fitTitle(
	text: string,
	box: TitleBox,
	system: LinkPreviewSystem,
): Promise<TitleFit> {
	await ensureLinkPreviewFonts(system);
	return measureTitleFit(text, box, system);
}

/** Fit in an effect; `null` until fonts are ready (keep the title hidden). */
export function useTitleFit(
	text: string,
	box: TitleBox,
	system: LinkPreviewSystem,
	override: TitleFit | null | undefined,
): TitleFit | null {
	const [fit, setFit] = useState<TitleFit | null>(null);
	const { width, height } = box;
	useEffect(() => {
		if (override) return;
		let cancelled = false;
		fitTitle(text, { width, height }, system).then((next) => {
			if (!cancelled) setFit(next);
		});
		return () => {
			cancelled = true;
		};
	}, [text, width, height, system, override]);
	return override ?? fit;
}
