import { existsSync } from "node:fs";
import {
	mkdir,
	readdir,
	readFile,
	rename,
	stat,
	writeFile,
} from "node:fs/promises";
import path from "node:path";

import { normalizeImage } from "@/lib/link-previews/definition-hash";
import {
	ALLOWED_SOURCE_FOLDERS,
	isAllowedSourcePath,
	MANIFEST_FILE,
	SOURCES_FOLDER,
	savedImageFile,
	webPath,
} from "@/lib/link-previews/server/paths";
import { LinkPreviewRequestError } from "@/lib/link-previews/server/request-guard";
import type {
	LinkPreviewEntry,
	LinkPreviewImage,
	LinkPreviewLayout,
	LinkPreviewManifest,
	LinkPreviewSourceOption,
} from "@/lib/link-previews/types";

/* ---------------------------------------------------------------- file io */

export async function readManifest(): Promise<LinkPreviewManifest> {
	return JSON.parse(
		await readFile(MANIFEST_FILE, "utf8"),
	) as LinkPreviewManifest;
}

/** Write to a temp file and rename it into place. */
export async function writeFileAtomic(
	file: string,
	data: string | Uint8Array,
): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
	await writeFile(temp, data);
	await rename(temp, file);
}

export async function writeManifest(
	manifest: LinkPreviewManifest,
): Promise<void> {
	await writeFileAtomic(
		MANIFEST_FILE,
		`${JSON.stringify(manifest, null, 2)}\n`,
	);
}

let queue: Promise<unknown> = Promise.resolve();

/** One manifest write at a time across the save and video endpoints. */
export function enqueueManifestWrite<T>(task: () => Promise<T>): Promise<T> {
	const run = queue.then(task, task);
	queue = run.catch(() => undefined);
	return run;
}

async function fileSize(file: string): Promise<number | null> {
	try {
		return (await stat(file)).size;
	} catch {
		return null;
	}
}

export interface SavedFileInfo {
	imageExists: boolean;
	imageBytes: number | null;
	videoBytes: number | null;
}

export async function savedFileInfo(
	entry: LinkPreviewEntry,
): Promise<SavedFileInfo> {
	const imageBytes = await fileSize(savedImageFile(entry.id));
	const videoBytes = entry.video
		? await fileSize(webPath(entry.video.src))
		: null;
	return { imageExists: imageBytes !== null, imageBytes, videoBytes };
}

const IMAGE_FILE = /\.(png|jpe?g|webp)$/i;

/** Every PNG, JPEG or WebP in the sources folder, then other images entries already use. */
export async function listSources(
	manifest: LinkPreviewManifest,
): Promise<LinkPreviewSourceOption[]> {
	const options: LinkPreviewSourceOption[] = [];
	const seen = new Set<string>();
	let names: string[] = [];
	try {
		names = await readdir(webPath(SOURCES_FOLDER));
	} catch {
		names = [];
	}
	for (const name of names.filter((n) => IMAGE_FILE.test(n)).sort()) {
		const src = `${SOURCES_FOLDER}/${name}`;
		seen.add(src);
		options.push({ src, label: name, folder: SOURCES_FOLDER });
	}
	for (const entry of manifest.entries) {
		const image = entry.image;
		if (image === null) continue;
		const srcs = "sheet" in image ? image.sheet : [image.src];
		for (const src of srcs) {
			if (seen.has(src)) continue;
			seen.add(src);
			options.push({
				src,
				label: path.posix.basename(src),
				folder: path.posix.dirname(src),
			});
		}
	}
	return options;
}

/* ---------------------------------------------------------------- validation */

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;
const LAYOUTS: readonly LinkPreviewLayout[] = [
	"type-only",
	"type-and-image",
	"image-only",
];

function bad(message: string, status = 400): never {
	throw new LinkPreviewRequestError(status, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkSource(src: unknown): string {
	if (!isAllowedSourcePath(src) || !existsSync(webPath(src))) {
		bad("Use an image from the picker.");
	}
	return src;
}

function inUnit(value: unknown): value is number {
	return (
		typeof value === "number" &&
		Number.isFinite(value) &&
		value >= 0 &&
		value <= 1
	);
}

function validateImage(raw: unknown): LinkPreviewImage {
	if (raw === null) return null;
	if (!isRecord(raw)) bad("Use an image from the picker.");
	if ("sheet" in raw) {
		const { sheet, columns } = raw;
		if (
			!Array.isArray(sheet) ||
			sheet.length < 1 ||
			sheet.length > 12 ||
			typeof columns !== "number" ||
			!Number.isInteger(columns) ||
			columns < 1 ||
			columns > 6
		) {
			bad("A sheet has 1 to 12 images in 1 to 6 columns.");
		}
		return { sheet: sheet.map(checkSource), columns };
	}
	const focus = raw.focus;
	if (!isRecord(focus) || !inUnit(focus.x) || !inUnit(focus.y)) {
		bad("The image focus must be between 0 and 1.");
	}
	const zoom = raw.zoom;
	if (
		zoom !== undefined &&
		(typeof zoom !== "number" || !Number.isFinite(zoom) || zoom < 1 || zoom > 4)
	) {
		bad("The zoom must be between 1 and 4.");
	}
	return normalizeImage({
		src: checkSource(raw.src),
		focus: { x: focus.x, y: focus.y },
		...(zoom === undefined ? {} : { zoom }),
	});
}

function nonBlank(value: unknown, max: number): value is string {
	return (
		typeof value === "string" && value.trim().length > 0 && value.length <= max
	);
}

/** Validates a posted entry; keeps the stored entry's `video`. Throws on refusal. */
export function validateEntry(
	raw: unknown,
	manifest: LinkPreviewManifest,
): LinkPreviewEntry {
	if (!isRecord(raw)) bad("Send a page.");
	const { id, path: pagePath, title, group, theme, alt, label, layout } = raw;
	if (typeof id !== "string" || id.length > 64 || !ID.test(id)) {
		bad("Choose a page.");
	}
	if (
		typeof pagePath !== "string" ||
		pagePath.length > 200 ||
		!PATH.test(pagePath)
	) {
		bad("Use a path such as /notes, lowercase, without a query or hash.");
	}
	if (!nonBlank(title, 200)) bad("Add a title.");
	let altText: string | undefined;
	if (alt !== undefined) {
		const trimmed = typeof alt === "string" ? alt.trim() : "";
		if (trimmed.length < 1 || trimmed.length > 420) {
			bad("The alt text must be 1 to 420 characters.");
		}
		altText = trimmed;
	}
	let labelText: string | undefined;
	if (label !== undefined) {
		const trimmed = typeof label === "string" ? label.trim() : "";
		if (trimmed.length < 1 || trimmed.length > 60) {
			bad("The label must be 1 to 60 characters.");
		}
		labelText = trimmed;
	}
	if (!nonBlank(group, 40)) bad("Add a group.");
	if (theme !== "light" && theme !== "dark")
		bad("Choose a theme: light or dark.");
	const image = validateImage(raw.image);
	const resolvedLayout = layout ?? (image ? "type-and-image" : "type-only");
	if (!LAYOUTS.includes(resolvedLayout as LinkPreviewLayout)) {
		bad("Choose a layout: type-only, type-and-image, image-only.");
	}
	if (resolvedLayout !== "type-only" && image === null) {
		bad("Choose an image for this layout.");
	}
	if (manifest.entries.some((e) => e.path === pagePath && e.id !== id)) {
		bad(`Another page already uses ${pagePath}.`, 409);
	}
	const previous = manifest.entries.find((e) => e.id === id);
	const entry: LinkPreviewEntry = {
		id,
		path: pagePath,
		title,
		group: group.trim(),
		theme,
		image,
		...(altText === undefined ? {} : { alt: altText }),
		...(labelText === undefined ? {} : { label: labelText }),
		layout: resolvedLayout as LinkPreviewLayout,
		version: null,
		savedHash: null,
		...(previous?.video ? { video: previous.video } : {}),
	};
	return entry;
}

export function sourceFolders(): readonly string[] {
	return ALLOWED_SOURCE_FOLDERS;
}
