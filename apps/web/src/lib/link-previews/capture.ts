"use client";

/**
 * Captures a share image frame to a 2400×1260 PNG in the browser, with no library:
 * clean offscreen render → inline images and the display font → SVG foreignObject → canvas.
 */

import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { fitTitle, type TitleFit } from "@/lib/link-previews/fit-title";
import { frameTitleBox, LinkPreviewFrame } from "@/lib/link-previews/templates";
import {
	fitsFrame,
	isSingleImage,
	LINK_PREVIEW_CAPTURE_HEIGHT,
	LINK_PREVIEW_CAPTURE_WIDTH,
	LINK_PREVIEW_FRAME_HEIGHT,
	LINK_PREVIEW_FRAME_WIDTH,
	type LinkPreviewEntry,
	type LinkPreviewLayout,
	type LinkPreviewSystem,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

export const TITLE_OVERFLOW_SAVE_MESSAGE =
	"The title doesn’t fit, even at 40px. Shorten it or break it differently, then save.";

/* ---------------------------------------------------------------- save method */

export type SaveMethod = "capture" | "source-bytes" | "source-redraw";

export function saveMethod(input: {
	width: number;
	height: number;
	zoom: number | undefined;
	sheet: boolean;
	layout: LinkPreviewLayout;
	png: boolean;
}): SaveMethod {
	const zoomOk = input.zoom === undefined || input.zoom === 1;
	if (
		input.layout !== "image-only" ||
		input.sheet ||
		!zoomOk ||
		!fitsFrame(input.width, input.height)
	) {
		return "capture";
	}
	return input.png ? "source-bytes" : "source-redraw";
}

/* ---------------------------------------------------------------- helpers */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function startsWithPngSignature(bytes: Uint8Array): boolean {
	return PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}

function blobToDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error ?? new Error("read failed"));
		reader.readAsDataURL(blob);
	});
}

async function fetchDataUrl(url: string): Promise<string> {
	const res = await fetch(url, { cache: "no-store" });
	if (!res.ok) throw new Error(`Couldn't load ${url}.`);
	return blobToDataUrl(await res.blob());
}

function pngSize(dataUrl: string): { width: number; height: number } {
	const binary = atob(
		dataUrl.slice(dataUrl.indexOf(",") + 1, dataUrl.indexOf(",") + 1 + 44),
	);
	const byte = (i: number) => binary.charCodeAt(i);
	if (binary.slice(12, 16) !== "IHDR") return { width: 0, height: 0 };
	const read = (o: number) =>
		((byte(o) << 24) |
			(byte(o + 1) << 16) |
			(byte(o + 2) << 8) |
			byte(o + 3)) >>>
		0;
	return { width: read(16), height: read(20) };
}

/* ---------------------------------------------------------------- font inlining */

const FONT_FORMATS = ["woff2", "woff", "truetype", "opentype"] as const;
const fontCssCache = new Map<string, string>();

function familyNames(family: string): string[] {
	return family
		.split(",")
		.map((part) => part.trim().replace(/^["']|["']$/g, ""))
		.filter(Boolean);
}

function formatFrom(url: string, declared: string | undefined): string | null {
	const fromRule = declared?.replace(/-variations$/, "");
	if (fromRule) {
		return (FONT_FORMATS as readonly string[]).includes(fromRule)
			? fromRule
			: null;
	}
	const ext = url.split("?")[0]?.split(".").pop()?.toLowerCase();
	const map: Record<string, string> = {
		woff2: "woff2",
		woff: "woff",
		ttf: "truetype",
		otf: "opentype",
	};
	return ext ? (map[ext] ?? null) : null;
}

interface FontRuleSource {
	url: string;
	format: string;
	weight: string;
	unicodeRange: string;
	family: string;
}

function collectFontRules(names: Set<string>): {
	found: boolean;
	usable: FontRuleSource[];
} {
	let found = false;
	const usable: FontRuleSource[] = [];
	for (const sheet of Array.from(document.styleSheets)) {
		let rules: CSSRuleList;
		try {
			rules = sheet.cssRules;
		} catch {
			continue;
		}
		for (const rule of Array.from(rules)) {
			if (!(rule instanceof CSSFontFaceRule)) continue;
			const family = rule.style
				.getPropertyValue("font-family")
				.trim()
				.replace(/^["']|["']$/g, "");
			if (!names.has(family)) continue;
			const style = rule.style.getPropertyValue("font-style").trim();
			if (style && style !== "normal") continue;
			found = true;
			const src = rule.style.getPropertyValue("src");
			const pattern =
				/url\((['"]?)([^'")]+)\1\)\s*(?:format\((['"]?)([^'")]+)\3\))?/g;
			for (const match of src.matchAll(pattern)) {
				const raw = match[2];
				if (!raw || raw.startsWith("data:")) continue;
				const format = formatFrom(raw, match[4]);
				if (!format) continue;
				const base = sheet.href ?? document.baseURI;
				usable.push({
					url: new URL(raw, base).href,
					format,
					weight: rule.style.getPropertyValue("font-weight").trim() || "400",
					unicodeRange: rule.style.getPropertyValue("unicode-range").trim(),
					family,
				});
				break;
			}
		}
	}
	return { found, usable };
}

async function inlineFontCss(family: string): Promise<string> {
	const cached = fontCssCache.get(family);
	if (cached !== undefined) return cached;
	const names = new Set(familyNames(family));
	const { found, usable } = collectFontRules(names);
	if (!found) {
		// Installed fonts: nothing to inline — the capturing machine resolves the stack.
		fontCssCache.set(family, "");
		return "";
	}
	if (usable.length === 0) {
		throw new Error(`Couldn't find the ${family} font on this page.`);
	}
	try {
		const parts = await Promise.all(
			usable.map(async (font) => {
				const data = await fetchDataUrl(font.url);
				const range = font.unicodeRange
					? `unicode-range:${font.unicodeRange};`
					: "";
				return `@font-face{font-family:"${font.family}";src:url(${data}) format("${font.format}");font-weight:${font.weight};font-style:normal;${range}}`;
			}),
		);
		const css = parts.join("");
		fontCssCache.set(family, css);
		return css;
	} catch (error) {
		fontCssCache.delete(family);
		throw error;
	}
}

/* ---------------------------------------------------------------- render + draw */

function renderOffscreen(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
	resolveSrc: (src: string) => string,
	titleFit: TitleFit | null,
): { frame: HTMLElement; dispose: () => void } {
	const host = document.createElement("div");
	host.setAttribute("aria-hidden", "true");
	host.inert = true;
	Object.assign(host.style, {
		position: "fixed",
		left: "-20000px",
		top: "0",
		width: `${LINK_PREVIEW_FRAME_WIDTH}px`,
		height: `${LINK_PREVIEW_FRAME_HEIGHT}px`,
		pointerEvents: "none",
	});
	document.body.appendChild(host);
	const root = createRoot(host);
	const dispose = () => {
		root.unmount();
		host.remove();
	};
	try {
		flushSync(() => {
			root.render(
				createElement(LinkPreviewFrame, {
					entry,
					system,
					resolveSrc,
					titleFit,
				}),
			);
		});
		const frame = host.querySelector<HTMLElement>("[data-og-frame]");
		if (!frame) throw new Error("The frame did not render.");
		return { frame, dispose };
	} catch (error) {
		dispose();
		throw error;
	}
}

/**
 * Resolves once the image has loaded. Uses load/error events rather than `decode()`,
 * which never settles for offscreen images in a hidden or background page.
 */
function imageReady(img: HTMLImageElement): Promise<void> {
	if (img.complete) {
		return img.naturalWidth > 0
			? Promise.resolve()
			: Promise.reject(new Error("image failed"));
	}
	return new Promise((resolve, reject) => {
		img.addEventListener("load", () => resolve(), { once: true });
		img.addEventListener("error", () => reject(new Error("image failed")), {
			once: true,
		});
	});
}

async function decodeImages(frame: HTMLElement): Promise<void> {
	await Promise.all(
		Array.from(frame.querySelectorAll("img")).map(async (img) => {
			try {
				await imageReady(img);
			} catch {
				throw new Error(`Couldn't load ${img.getAttribute("src")}.`);
			}
		}),
	);
}

async function inlineImages(
	frame: HTMLElement,
	clone: HTMLElement,
): Promise<void> {
	const originals = Array.from(frame.querySelectorAll("img"));
	const copies = Array.from(clone.querySelectorAll("img"));
	await Promise.all(
		originals.map(async (img, i) => {
			const target = copies[i];
			if (!target) return;
			target.setAttribute("src", await fetchDataUrl(img.currentSrc || img.src));
		}),
	);
}

async function loadImage(src: string): Promise<HTMLImageElement> {
	const img = new Image();
	await new Promise<void>((resolve, reject) => {
		img.onload = () => resolve();
		img.onerror = () =>
			reject(new Error("This browser can’t draw the capture."));
		img.src = src;
	});
	return img;
}

/** One animation frame — or 100ms when frames are paused (background tab, hidden pane). */
function nextFrame(): Promise<void> {
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, 100);
		requestAnimationFrame(() => {
			clearTimeout(timer);
			resolve();
		});
	});
}

async function drawSvg(svg: string): Promise<string> {
	const img = await loadImage(
		`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
	);
	const canvas = document.createElement("canvas");
	canvas.width = LINK_PREVIEW_CAPTURE_WIDTH;
	canvas.height = LINK_PREVIEW_CAPTURE_HEIGHT;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("This browser can’t draw the capture.");
	ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
	// Safari may paint a foreignObject's fonts and images only on a later draw.
	await nextFrame();
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
	return canvas.toDataURL("image/png");
}

/** Capture `entry` under `system.template` to a `data:image/png;base64,` string. */
export async function captureLinkPreview(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
	resolveSrc: (src: string) => string,
): Promise<string> {
	let titleFit: TitleFit | null = null;
	const titleBox = frameTitleBox(entry, system);
	if (titleBox) {
		titleFit = await fitTitle(entry.title, titleBox, system);
		if (titleFit.overflow) throw new Error(TITLE_OVERFLOW_SAVE_MESSAGE);
	}

	const { frame, dispose } = renderOffscreen(
		entry,
		system,
		resolveSrc,
		titleFit,
	);
	try {
		await decodeImages(frame);
		const clone = frame.cloneNode(true) as HTMLElement;
		await inlineImages(frame, clone);
		const fontCss = await inlineFontCss(system.font.family);
		const markup = new XMLSerializer().serializeToString(clone);
		const W = LINK_PREVIEW_FRAME_WIDTH;
		const H = LINK_PREVIEW_FRAME_HEIGHT;
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${LINK_PREVIEW_CAPTURE_WIDTH}" height="${LINK_PREVIEW_CAPTURE_HEIGHT}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${W}px;height:${H}px;margin:0;padding:0;overflow:hidden"><style>${fontCss}</style>${markup}</div></foreignObject></svg>`;
		const png = await drawSvg(svg);
		const size = pngSize(png);
		if (
			size.width !== LINK_PREVIEW_CAPTURE_WIDTH ||
			size.height !== LINK_PREVIEW_CAPTURE_HEIGHT
		) {
			throw new Error(
				`The capture came out ${size.width}×${size.height}, not 2400×1260.`,
			);
		}
		return png;
	} finally {
		dispose();
	}
}

/** The PNG to save: the capture, or the source itself for an Image only page that fits. */
export async function makeLinkPreviewPng(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
	resolveSrc: (src: string) => string,
): Promise<string> {
	const layout = resolveEntryLayout(entry);
	const image = entry.image;
	if (layout !== "image-only" || !isSingleImage(image)) {
		return captureLinkPreview(entry, system, resolveSrc);
	}
	const res = await fetch(resolveSrc(image.src), { cache: "no-store" });
	if (!res.ok) throw new Error(`Couldn't load ${image.src}.`);
	const blob = await res.blob();
	const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
	const bitmap = await createImageBitmap(blob);
	const method = saveMethod({
		width: bitmap.width,
		height: bitmap.height,
		zoom: image.zoom,
		sheet: false,
		layout,
		png: startsWithPngSignature(head),
	});
	if (method === "capture") {
		bitmap.close();
		return captureLinkPreview(entry, system, resolveSrc);
	}
	if (method === "source-bytes") {
		bitmap.close();
		return blobToDataUrl(blob);
	}
	const canvas = document.createElement("canvas");
	canvas.width = bitmap.width;
	canvas.height = bitmap.height;
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
	bitmap.close();
	return canvas.toDataURL("image/png");
}
