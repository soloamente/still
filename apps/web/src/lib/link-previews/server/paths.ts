import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Where Link Previews keeps its files, relative to the web app (`apps/web`).
 * Dev-only: imported by the tool page and its `route.dev.ts` endpoints.
 */

const MANIFEST_NAME = "og-images.json";

/** `next dev` runs in `apps/web`; fall back for a server started from the repo root. */
export const WEB_ROOT = existsSync(path.join(process.cwd(), MANIFEST_NAME))
	? process.cwd()
	: path.join(process.cwd(), "apps", "web");

export const MANIFEST_FILE = path.join(WEB_ROOT, MANIFEST_NAME);
/** Settings for the generated film/series/game/person cards. */
export const CATALOGUE_FILE = path.join(WEB_ROOT, "og-catalogue.json");
export const SERVED_FOLDER = "public";
/** Sources live outside the served folder; the tool reads them through its source route. */
export const SOURCES_FOLDER = "og/sources";
/** Folders a source may come from: the sources folder plus those entries used at setup. */
export const ALLOWED_SOURCE_FOLDERS: readonly string[] = [SOURCES_FOLDER];
/** The registry file, from the repo root, for the "Make your own" prompt. */
export const REGISTRY_PATH = "apps/web/src/lib/link-previews/templates.tsx";

export function webPath(relative: string): string {
	return path.join(WEB_ROOT, relative);
}

export function savedImageFile(id: string): string {
	return path.join(WEB_ROOT, SERVED_FOLDER, "og", `${id}.png`);
}

export function savedVideoRelative(id: string): string {
	return `${SERVED_FOLDER}/og/${id}.mp4`;
}

const SOURCE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*\.(png|jpe?g|webp)$/;

/** A manifest source path the save endpoint accepts (existence is checked separately). */
export function isAllowedSourcePath(src: unknown): src is string {
	if (typeof src !== "string" || src.length === 0 || src.length > 300) {
		return false;
	}
	if (path.posix.normalize(src) !== src || src.startsWith("/")) return false;
	const folder = path.posix.dirname(src);
	const name = path.posix.basename(src);
	return ALLOWED_SOURCE_FOLDERS.includes(folder) && SOURCE_NAME.test(name);
}

/** Browser URL for a manifest source: public files by path, sources via the source route. */
export function sourceUrl(src: string): string {
	if (src.startsWith(`${SERVED_FOLDER}/`)) {
		return src.slice(SERVED_FOLDER.length);
	}
	return `/link-previews/source?file=${encodeURIComponent(path.posix.basename(src))}`;
}
