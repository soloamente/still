import { link, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { SOURCES_FOLDER, webPath } from "@/lib/link-previews/server/paths";
import {
	errorReply,
	guardWrite,
	jsonReply,
	LinkPreviewRequestError,
	readJsonLimited,
} from "@/lib/link-previews/server/request-guard";

/** Dev-only: put one of the person's images into the sources folder, never overwriting. */

const FILE_LIMIT = 10 * 1024 * 1024;
const BODY_LIMIT = Math.ceil((FILE_LIMIT * 4) / 3) + 64 * 1024;
const TOO_LARGE = "Images can be up to 10 MB.";

function detectExtension(bytes: Buffer): "png" | "jpg" | "webp" | null {
	const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
	if (png.every((b, i) => bytes[i] === b)) return "png";
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
	if (
		bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
		bytes.subarray(8, 12).toString("latin1") === "WEBP"
	) {
		return "webp";
	}
	return null;
}

function slugFileName(name: string): string {
	const withoutExt = name.replace(/\.[^.]*$/, "");
	const slug = withoutExt
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60)
		.replace(/-+$/g, "");
	return slug || "image";
}

async function placeFile(
	folder: string,
	base: string,
	ext: string,
	bytes: Buffer,
): Promise<string> {
	await mkdir(folder, { recursive: true });
	const temp = path.join(folder, `.upload-${process.pid}-${Date.now()}.tmp`);
	await writeFile(temp, bytes);
	try {
		for (let n = 1; n <= 999; n += 1) {
			const name = n === 1 ? `${base}.${ext}` : `${base}-${n}.${ext}`;
			try {
				await link(temp, path.join(folder, name));
				return name;
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
			}
		}
		throw new LinkPreviewRequestError(409, "Too many files with this name.");
	} finally {
		await unlink(temp).catch(() => undefined);
	}
}

export async function POST(req: Request): Promise<Response> {
	const refused = guardWrite(req, ["application/json"]);
	if (refused) return refused;
	try {
		const body = await readJsonLimited(req, BODY_LIMIT, () => TOO_LARGE);
		const { name, data } = (body ?? {}) as Record<string, unknown>;
		if (
			typeof name !== "string" ||
			name.length > 200 ||
			typeof data !== "string"
		) {
			throw new LinkPreviewRequestError(400, "Send { name, data }.");
		}
		const comma = data.indexOf(",");
		if (
			!data.startsWith("data:") ||
			comma < 0 ||
			!data.slice(0, comma).endsWith(";base64")
		) {
			throw new LinkPreviewRequestError(
				400,
				"Send the file as a base64 data URL.",
			);
		}
		const bytes = Buffer.from(data.slice(comma + 1), "base64");
		if (bytes.length > FILE_LIMIT) {
			throw new LinkPreviewRequestError(413, TOO_LARGE);
		}
		const ext = detectExtension(bytes);
		if (!ext) {
			throw new LinkPreviewRequestError(
				415,
				"Upload a PNG, JPEG or WebP image.",
			);
		}
		const fileName = await placeFile(
			webPath(SOURCES_FOLDER),
			slugFileName(name),
			ext,
			bytes,
		);
		return jsonReply({
			source: {
				src: `${SOURCES_FOLDER}/${fileName}`,
				label: fileName,
				folder: SOURCES_FOLDER,
			},
		});
	} catch (error) {
		if (error instanceof LinkPreviewRequestError) {
			return errorReply(error.status, error.message);
		}
		console.error("[link-previews] upload failed", error);
		return errorReply(500, "The image could not be uploaded. Try again.");
	}
}
