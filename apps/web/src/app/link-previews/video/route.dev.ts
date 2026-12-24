import { createHash } from "node:crypto";

import {
	enqueueManifestWrite,
	readManifest,
	writeFileAtomic,
	writeManifest,
} from "@/lib/link-previews/server/manifest-store";
import { savedVideoRelative, webPath } from "@/lib/link-previews/server/paths";
import {
	errorReply,
	guardWrite,
	jsonReply,
	LinkPreviewRequestError,
	readBodyLimited,
	readJsonLimited,
	requestMediaType,
} from "@/lib/link-previews/server/request-guard";
import type { LinkPreviewVideo } from "@/lib/link-previews/types";

/** Dev-only: add, replace or remove one page's optional MP4 (`og:video` for Messages). */

const VIDEO_LIMIT = 8 * 1024 * 1024;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MP4_BRANDS = new Set([
	"isom",
	"iso2",
	"iso3",
	"iso4",
	"iso5",
	"iso6",
	"mp41",
	"mp42",
	"avc1",
	"M4V ",
	"mmp4",
	"MSNV",
	"dash",
]);

function megabytes(bytes: number): string {
	const mb = bytes / 1_000_000;
	return `${mb < 0.1 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}

function checkId(id: unknown): string {
	if (typeof id !== "string" || id.length > 64 || !ID.test(id)) {
		throw new LinkPreviewRequestError(400, "Choose a page.");
	}
	return id;
}

function pixelDimension(value: string | null, label: string): number {
	const n = Number(value);
	if (!Number.isInteger(n) || n < 1 || n > 8192) {
		throw new LinkPreviewRequestError(
			400,
			`Send the video's ${label} in pixels.`,
		);
	}
	return n;
}

async function removeVideo(req: Request): Promise<Response> {
	const body = await readJsonLimited(
		req,
		4 * 1024,
		() => "Send a video, or { id, remove: true }.",
	);
	const { id, remove } = (body ?? {}) as Record<string, unknown>;
	if (remove !== true) {
		throw new LinkPreviewRequestError(
			400,
			"Send a video, or { id, remove: true }.",
		);
	}
	const pageId = checkId(id);
	const kept = await enqueueManifestWrite(async () => {
		const manifest = await readManifest();
		const entry = manifest.entries.find((e) => e.id === pageId);
		if (!entry) {
			throw new LinkPreviewRequestError(404, `No page has the id ${pageId}.`);
		}
		const previous = entry.video?.src;
		const { video: _video, ...rest } = entry;
		await writeManifest({
			...manifest,
			entries: manifest.entries.map((e) => (e.id === pageId ? rest : e)),
		});
		return previous;
	});
	return jsonReply(kept ? { kept } : {});
}

async function addVideo(req: Request): Promise<Response> {
	const url = new URL(req.url);
	const pageId = checkId(url.searchParams.get("id"));
	const width = pixelDimension(url.searchParams.get("width"), "width");
	const height = pixelDimension(url.searchParams.get("height"), "height");
	const bytes = Buffer.from(
		await readBodyLimited(req, VIDEO_LIMIT, (size) =>
			size === null
				? "Videos can be up to 8.4 MB."
				: `Videos can be up to 8.4 MB. This one is ${megabytes(size)}.`,
		),
	);
	if (bytes.length === 0)
		throw new LinkPreviewRequestError(400, "Nothing was sent.");
	const isMp4 =
		bytes.subarray(4, 8).toString("latin1") === "ftyp" &&
		MP4_BRANDS.has(bytes.subarray(8, 12).toString("latin1"));
	if (!isMp4)
		throw new LinkPreviewRequestError(415, "That isn’t an MP4 video.");

	const src = savedVideoRelative(pageId);
	const video: LinkPreviewVideo = {
		src,
		type: "video/mp4",
		width,
		height,
		version: createHash("sha256").update(bytes).digest("hex").slice(0, 12),
	};
	await enqueueManifestWrite(async () => {
		const manifest = await readManifest();
		if (!manifest.entries.some((e) => e.id === pageId)) {
			throw new LinkPreviewRequestError(
				404,
				`No page has the id ${pageId}. Save the page's image first.`,
			);
		}
		if (manifest.entries.some((e) => e.id !== pageId && e.video?.src === src)) {
			throw new LinkPreviewRequestError(
				409,
				`Another page already uses ${src}.`,
			);
		}
		await writeFileAtomic(webPath(src), bytes);
		await writeManifest({
			...manifest,
			entries: manifest.entries.map((e) =>
				e.id === pageId ? { ...e, video } : e,
			),
		});
	});
	return jsonReply({ video, bytes: bytes.length });
}

export async function POST(req: Request): Promise<Response> {
	const refused = guardWrite(req, ["video/mp4", "application/json"]);
	if (refused) return refused;
	const isRemove = requestMediaType(req) === "application/json";
	try {
		return isRemove ? await removeVideo(req) : await addVideo(req);
	} catch (error) {
		if (error instanceof LinkPreviewRequestError) {
			return errorReply(error.status, error.message);
		}
		console.error("[link-previews] video failed", error);
		return errorReply(
			500,
			isRemove
				? "The video could not be removed. Try again."
				: "The video could not be saved. Try again.",
		);
	}
}
