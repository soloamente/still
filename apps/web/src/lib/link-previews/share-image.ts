import type { Metadata } from "next";
import {
	LINK_PREVIEW_CAPTURE_HEIGHT,
	LINK_PREVIEW_CAPTURE_WIDTH,
	type LinkPreviewManifest,
} from "@/lib/link-previews/types";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "@/lib/og/og-image-metadata";
import manifestJson from "../../../og-images.json";

/**
 * Saved Link Previews share images (`og-images.json` → `public/og/<id>.png`).
 * URLs are root-relative and resolve against `metadataBase` (the request host).
 */

const manifest = manifestJson as LinkPreviewManifest;

export interface ShareImage {
	url: string;
	width: number;
	height: number;
	type: string;
	alt: string;
}

export interface ShareVideo {
	url: string;
	type: "video/mp4";
	width: number;
	height: number;
}

function comparablePath(path: string): string {
	const bare = path.split(/[?#]/)[0] ?? "/";
	return bare.length > 1 ? bare.replace(/\/+$/, "") : "/";
}

function entryFor(path: string) {
	const target = comparablePath(path);
	return manifest.entries.find((entry) => entry.path === target);
}

/** The saved share image for `path`, or `undefined` when none has been saved. */
export function shareImage(path: string): ShareImage | undefined {
	const entry = entryFor(path);
	if (!entry?.version) return undefined;
	return {
		url: `/og/${entry.id}.png?v=${entry.version}`,
		// Captures are 2400×1260; an Image only page saved as its own file is at most that.
		width: LINK_PREVIEW_CAPTURE_WIDTH,
		height: LINK_PREVIEW_CAPTURE_HEIGHT,
		type: "image/png",
		alt: (entry.alt ?? entry.title).replace(/\s*\n\s*/g, " "),
	};
}

/** The page's optional MP4 (Messages plays `og:video`; every other app shows the image). */
export function shareVideo(path: string): ShareVideo | undefined {
	const entry = entryFor(path);
	if (!entry?.version || !entry.video) return undefined;
	const publicPath = entry.video.src.replace(/^public/, "");
	const version = entry.video.version ? `?v=${entry.video.version}` : "";
	return {
		url: `${publicPath}${version}`,
		type: "video/mp4",
		width: entry.video.width,
		height: entry.video.height,
	};
}

/**
 * `openGraph` + `twitter` image fields for a page: its saved share image, else the
 * generated fallback route it used before (so a page never goes without an image).
 */
export function shareImageMetadataFields(
	path: string,
	fallback: { url: string; alt: string },
): {
	openGraph: NonNullable<Metadata["openGraph"]>;
	twitter: NonNullable<Metadata["twitter"]>;
} {
	const saved = shareImage(path);
	const video = shareVideo(path);
	const image = saved ?? {
		url: fallback.url,
		width: OG_IMAGE_WIDTH,
		height: OG_IMAGE_HEIGHT,
		alt: fallback.alt,
	};
	return {
		openGraph: {
			images: [image],
			...(video ? { videos: [video] } : {}),
		},
		twitter: {
			card: "summary_large_image",
			images: [{ url: image.url, alt: image.alt }],
		},
	};
}
