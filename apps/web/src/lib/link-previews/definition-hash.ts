/**
 * What a saved share image was drawn from, hashed so the tool can tell when it is stale.
 * Shared by the browser tool and the save endpoint — they must hash the same normalized
 * object (no `zoom: 1`, no undefined keys, lowercase color).
 */

import { templateUses } from "@/lib/link-previews/template-names";
import {
	isSingleImage,
	type LinkPreviewEntry,
	type LinkPreviewImage,
	type LinkPreviewSystem,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

type Json =
	| string
	| number
	| boolean
	| null
	| undefined
	| Json[]
	| { [key: string]: Json };

/** JSON with object keys sorted and `undefined` values dropped. */
export function canonicalJson(value: unknown): string {
	return JSON.stringify(sortKeys(value as Json));
}

function sortKeys(value: Json): Json {
	if (Array.isArray(value)) return value.map(sortKeys);
	if (value === null || typeof value !== "object") return value;
	const out: { [key: string]: Json } = {};
	for (const key of Object.keys(value).sort()) {
		const child = value[key];
		if (child !== undefined) out[key] = sortKeys(child);
	}
	return out;
}

/** 32-bit FNV-1a over UTF-16 code units, as 8 hex digits. */
export function fnv1a32(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(16).padStart(8, "0");
}

/** Drop `zoom` when it is 1, so browser and server hash identical shapes. */
export function normalizeImage(image: LinkPreviewImage): LinkPreviewImage {
	if (!isSingleImage(image)) return image;
	const { zoom, ...rest } = image;
	return zoom === undefined || zoom === 1 ? rest : { ...rest, zoom };
}

/** The `system` block as it is saved under `template` and `color`. */
export function systemForTemplate(
	system: LinkPreviewSystem,
	template: string,
	color: string | undefined,
): LinkPreviewSystem {
	const { color: _previous, ...rest } = system;
	const lower = color?.toLowerCase();
	return lower === undefined
		? { ...rest, template }
		: { ...rest, template, color: lower };
}

/**
 * Hash of what is drawn for `entry` under `system` (whose `template` is the current one).
 */
export function definitionHash(
	entry: LinkPreviewEntry,
	system: LinkPreviewSystem,
): string {
	const layout = resolveEntryLayout(entry);
	const image = normalizeImage(entry.image);
	const alt = entry.alt;
	if (layout === "image-only") {
		return fnv1a32(canonicalJson({ title: entry.title, layout, image, alt }));
	}
	const uses = templateUses(system.template);
	const { color: _color, ...withoutColor } = system;
	const hashedSystem = uses.color
		? { ...system, color: system.color?.toLowerCase() }
		: withoutColor;
	return fnv1a32(
		canonicalJson({
			title: entry.title,
			label: entry.label,
			theme: entry.theme,
			layout,
			image: layout === "type-only" ? null : image,
			alt,
			system: hashedSystem,
		}),
	);
}
