/**
 * Shared guard for the dev-only Link Previews endpoints: development mode, POST, a local
 * caller, the tool's own page, and a bounded body. Replies are JSON with `no-store`.
 */

export class LinkPreviewRequestError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

export function jsonReply(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json",
			"Cache-Control": "no-store",
			"X-Robots-Tag": "noindex",
		},
	});
}

export function errorReply(status: number, message: string): Response {
	return jsonReply({ error: message }, status);
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const LOCAL_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function isLocalCaller(req: Request): boolean {
	const host = req.headers.get("host") ?? "";
	if (!LOCAL_HOST.test(host)) return false;
	const url = new URL(req.url);
	if (url.protocol !== "http:" || !LOCAL_HOST.test(url.host)) return false;
	if (req.headers.has("forwarded")) return false;
	const forwardedHost = req.headers.get("x-forwarded-host");
	if (forwardedHost !== null && forwardedHost !== host) return false;
	for (const name of ["x-forwarded-for", "x-real-ip"]) {
		const value = req.headers.get(name);
		if (value === null) continue;
		const addresses = value.split(",").map((part) => part.trim());
		if (addresses.some((address) => !LOCAL_ADDRESSES.has(address))) {
			return false;
		}
	}
	return true;
}

function mediaType(req: Request): string {
	return (req.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
}

/** Returns a refusal, or `null` when the write may proceed. */
export function guardWrite(
	req: Request,
	contentTypes: readonly string[],
): Response | null {
	if (process.env.NODE_ENV !== "development") {
		return errorReply(403, "Development only.");
	}
	if (req.method !== "POST") return errorReply(403, "POST only.");
	if (!isLocalCaller(req)) return errorReply(403, "Local requests only.");
	const host = req.headers.get("host") ?? "";
	if (
		req.headers.get("origin") !== `http://${host}` ||
		req.headers.get("sec-fetch-site") !== "same-origin" ||
		req.headers.get("x-link-previews") !== "1"
	) {
		return errorReply(403, "Use the Link Previews tool.");
	}
	if (!contentTypes.includes(mediaType(req))) {
		return errorReply(403, "Send JSON.");
	}
	return null;
}

/** For GET routes the tool reads (source images). */
export function guardLocalRead(req: Request): Response | null {
	if (process.env.NODE_ENV !== "development") {
		return errorReply(403, "Development only.");
	}
	if (!isLocalCaller(req)) return errorReply(403, "Local requests only");
	return null;
}

export function requestMediaType(req: Request): string {
	return mediaType(req);
}

/** Reads the body as a stream, refusing with 413 as soon as it passes `limit` bytes. */
export async function readBodyLimited(
	req: Request,
	limit: number,
	tooLarge: (bytes: number | null) => string,
): Promise<Uint8Array> {
	const declared = Number(req.headers.get("content-length"));
	if (Number.isFinite(declared) && declared > limit) {
		throw new LinkPreviewRequestError(413, tooLarge(declared));
	}
	if (!req.body) return new Uint8Array(0);
	const reader = req.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > limit) {
			await reader.cancel();
			throw new LinkPreviewRequestError(413, tooLarge(null));
		}
		chunks.push(value);
	}
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

export async function readJsonLimited(
	req: Request,
	limit: number,
	tooLarge: (bytes: number | null) => string,
): Promise<unknown> {
	const bytes = await readBodyLimited(req, limit, tooLarge);
	try {
		return JSON.parse(new TextDecoder().decode(bytes));
	} catch {
		throw new LinkPreviewRequestError(400, "Send JSON.");
	}
}
