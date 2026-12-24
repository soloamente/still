"use client";

import type {
	LinkPreviewEntry,
	LinkPreviewSourceOption,
	LinkPreviewVideo,
} from "@/lib/link-previews/types";

/** Browser calls to the dev-only Link Previews endpoints. */

const TOOL_HEADERS = { "x-link-previews": "1" } as const;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

async function call<T>(
	url: string,
	init: RequestInit,
	fallback: string,
): Promise<Result<T>> {
	try {
		const res = await fetch(url, {
			...init,
			method: "POST",
			cache: "no-store",
			headers: { ...TOOL_HEADERS, ...init.headers },
		});
		const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
		if (!res.ok) return { ok: false, error: body.error ?? fallback };
		return { ok: true, value: body };
	} catch {
		return { ok: false, error: fallback };
	}
}

export function saveEntry(body: {
	entry: LinkPreviewEntry;
	png: string;
	template: string;
	color?: string;
}): Promise<Result<{ entry: LinkPreviewEntry; file: string; bytes: number }>> {
	return call(
		"/link-previews/save",
		{
			body: JSON.stringify(body),
			headers: { "Content-Type": "application/json" },
		},
		"The image could not be saved. Your draft is still here; try again.",
	);
}

export function uploadSource(body: {
	name: string;
	data: string;
}): Promise<Result<{ source: LinkPreviewSourceOption }>> {
	return call(
		"/link-previews/upload",
		{
			body: JSON.stringify(body),
			headers: { "Content-Type": "application/json" },
		},
		"The image could not be uploaded. Try again.",
	);
}

export function uploadVideo(
	id: string,
	file: File,
	size: { width: number; height: number },
): Promise<Result<{ video: LinkPreviewVideo; bytes: number }>> {
	const query = new URLSearchParams({
		id,
		width: String(size.width),
		height: String(size.height),
	});
	return call(
		`/link-previews/video?${query}`,
		{ body: file, headers: { "Content-Type": "video/mp4" } },
		"The video could not be saved. Try again.",
	);
}

export function removeVideo(id: string): Promise<Result<{ kept?: string }>> {
	return call(
		"/link-previews/video",
		{
			body: JSON.stringify({ id, remove: true }),
			headers: { "Content-Type": "application/json" },
		},
		"The video could not be removed. Try again.",
	);
}

export function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error ?? new Error("read failed"));
		reader.readAsDataURL(file);
	});
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
export const IMAGE_LIMIT = 10 * 1024 * 1024;

/** Checks an image before upload; returns a refusal sentence or null. */
export function checkImageFile(file: File): string | null {
	if (!IMAGE_TYPES.has(file.type)) return "Upload a PNG, JPEG or WebP image.";
	if (file.size > IMAGE_LIMIT) return "Images can be up to 10 MB.";
	return null;
}

/** Sources outside `public/` load through the dev-only source route. */
export function sourceUrl(src: string): string {
	if (src.startsWith("public/")) return src.slice("public".length);
	const name = src.split("/").pop() ?? src;
	return `/link-previews/source?file=${encodeURIComponent(name)}`;
}

/* ---------------------------------------------------------------- sitemap */

/**
 * Sitemap paths the tool lists. Public lists (`/l/…`) keep their generated `/og/list`
 * images and `/sign-up` is an auth page, so neither is a Link Previews page.
 */
const EXCLUDED_PATHS = new Set(["/sign-up"]);
const EXCLUDED_PREFIXES = ["/l/"];
const VALID_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;

function locPaths(doc: Document): string[] {
	return Array.from(doc.getElementsByTagName("loc"))
		.map((loc) => loc.textContent?.trim() ?? "")
		.filter(Boolean)
		.map((value) => {
			try {
				const decoded = decodeURI(new URL(value, location.origin).pathname);
				return decoded.length > 1 ? decoded.replace(/\/+$/, "") : "/";
			} catch {
				return "";
			}
		})
		.filter(Boolean);
}

async function fetchXml(path: string): Promise<Document | null> {
	try {
		const res = await fetch(path, { cache: "no-store" });
		if (!res.ok) return null;
		const doc = new DOMParser().parseFromString(
			await res.text(),
			"application/xml",
		);
		return doc.getElementsByTagName("parsererror").length ? null : doc;
	} catch {
		return null;
	}
}

export async function fetchSitemapPaths(): Promise<string[]> {
	const doc = await fetchXml("/sitemap.xml");
	if (!doc) return [];
	let paths: string[];
	if (doc.getElementsByTagName("sitemapindex").length) {
		const children = await Promise.all(locPaths(doc).map((p) => fetchXml(p)));
		paths = children.flatMap((child) => (child ? locPaths(child) : []));
	} else {
		paths = locPaths(doc);
	}
	return [...new Set(paths)].filter(
		(p) =>
			VALID_PATH.test(p) &&
			!EXCLUDED_PATHS.has(p) &&
			!EXCLUDED_PREFIXES.some((prefix) => p.startsWith(prefix)),
	);
}
