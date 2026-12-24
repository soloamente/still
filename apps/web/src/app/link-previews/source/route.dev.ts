import { readFile } from "node:fs/promises";
import path from "node:path";

import { SOURCES_FOLDER, webPath } from "@/lib/link-previews/server/paths";
import { guardLocalRead } from "@/lib/link-previews/server/request-guard";

/** Dev-only: serve one file from the sources folder (the site doesn't serve it). */

const FILE = /^[a-z0-9-]+\.(png|jpe?g|webp)$/;
const TYPES: Record<string, string> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	webp: "image/webp",
};

function notFound(): Response {
	return new Response("Not found", {
		status: 404,
		headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
	});
}

export async function GET(req: Request): Promise<Response> {
	const refused = guardLocalRead(req);
	if (refused) return refused;
	const file = new URL(req.url).searchParams.get("file") ?? "";
	const match = FILE.exec(file);
	if (!match?.[1]) return notFound();
	try {
		const bytes = await readFile(path.join(webPath(SOURCES_FOLDER), file));
		return new Response(new Uint8Array(bytes), {
			headers: {
				"Content-Type": TYPES[match[1]] ?? "application/octet-stream",
				"Cache-Control": "no-store",
				"X-Robots-Tag": "noindex",
			},
		});
	} catch {
		return notFound();
	}
}
