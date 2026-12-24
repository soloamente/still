import { createHash } from "node:crypto";

import {
	definitionHash,
	systemForTemplate,
} from "@/lib/link-previews/definition-hash";
import {
	enqueueManifestWrite,
	readManifest,
	validateEntry,
	writeFileAtomic,
	writeManifest,
} from "@/lib/link-previews/server/manifest-store";
import { savedImageFile } from "@/lib/link-previews/server/paths";
import {
	errorReply,
	guardWrite,
	jsonReply,
	LinkPreviewRequestError,
	readJsonLimited,
} from "@/lib/link-previews/server/request-guard";
import {
	isLinkPreviewTemplateName,
	LINK_PREVIEW_TEMPLATE_NAMES,
} from "@/lib/link-previews/template-names";
import {
	fitsFrame,
	isSingleImage,
	LINK_PREVIEW_CAPTURE_HEIGHT,
	LINK_PREVIEW_CAPTURE_WIDTH,
	type LinkPreviewEntry,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

/** Dev-only: write one page's PNG and its manifest entry. */

const BODY_LIMIT = 10 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_PREFIX = "data:image/png;base64,";
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function decodePng(png: unknown): Buffer {
	if (typeof png !== "string" || !png.startsWith(PNG_PREFIX)) {
		throw new LinkPreviewRequestError(400, "Send the image as a PNG.");
	}
	const bytes = Buffer.from(png.slice(PNG_PREFIX.length), "base64");
	const signed = PNG_SIGNATURE.every((b, i) => bytes[i] === b);
	if (!signed || bytes.subarray(12, 16).toString("latin1") !== "IHDR") {
		throw new LinkPreviewRequestError(400, "Send the image as a PNG.");
	}
	return bytes;
}

function checkPngSize(bytes: Buffer, entry: LinkPreviewEntry): void {
	const width = bytes.readUInt32BE(16);
	const height = bytes.readUInt32BE(20);
	const image = entry.image;
	const asSource =
		resolveEntryLayout(entry) === "image-only" &&
		isSingleImage(image) &&
		(image.zoom === undefined || image.zoom === 1);
	if (asSource) {
		if (!fitsFrame(width, height)) {
			throw new LinkPreviewRequestError(
				400,
				"The PNG must have the frame’s shape (1200:630, within 1%) and be at most 2400×1260.",
			);
		}
		return;
	}
	if (
		width !== LINK_PREVIEW_CAPTURE_WIDTH ||
		height !== LINK_PREVIEW_CAPTURE_HEIGHT
	) {
		throw new LinkPreviewRequestError(
			400,
			"The PNG must be exactly 2400×1260.",
		);
	}
}

export async function POST(req: Request): Promise<Response> {
	const refused = guardWrite(req, ["application/json"]);
	if (refused) return refused;
	try {
		const body = await readJsonLimited(
			req,
			BODY_LIMIT,
			() => "The image is too large to save.",
		);
		if (typeof body !== "object" || body === null) {
			throw new LinkPreviewRequestError(400, "Send JSON.");
		}
		const {
			entry: rawEntry,
			png,
			template,
			color,
		} = body as Record<string, unknown>;
		if (!isLinkPreviewTemplateName(template)) {
			throw new LinkPreviewRequestError(
				400,
				`Choose a template: ${LINK_PREVIEW_TEMPLATE_NAMES.join(", ")}.`,
			);
		}
		if (
			color !== undefined &&
			(typeof color !== "string" || !HEX_COLOR.test(color))
		) {
			throw new LinkPreviewRequestError(
				400,
				"The color must be a six-digit hex, such as #000000.",
			);
		}
		const bytes = decodePng(png);

		const result = await enqueueManifestWrite(async () => {
			const manifest = await readManifest();
			const entry = validateEntry(rawEntry, manifest);
			checkPngSize(bytes, entry);
			const nextColor =
				typeof color === "string" ? color.toLowerCase() : manifest.system.color;
			const system = systemForTemplate(manifest.system, template, nextColor);
			const saved: LinkPreviewEntry = {
				...entry,
				version: createHash("sha256").update(bytes).digest("hex").slice(0, 12),
				savedHash: definitionHash(entry, system),
			};
			const exists = manifest.entries.some((e) => e.id === saved.id);
			const entries = exists
				? manifest.entries.map((e) => (e.id === saved.id ? saved : e))
				: [...manifest.entries, saved];
			const file = savedImageFile(saved.id);
			await writeFileAtomic(file, bytes);
			await writeManifest({ system, entries });
			return {
				entry: saved,
				file: `public/og/${saved.id}.png`,
				bytes: bytes.length,
			};
		});
		return jsonReply(result);
	} catch (error) {
		if (error instanceof LinkPreviewRequestError) {
			return errorReply(error.status, error.message);
		}
		console.error("[link-previews] save failed", error);
		return errorReply(
			500,
			"The image could not be saved. Your draft is still here; try again.",
		);
	}
}
