import { coverArchiveUrl } from "@/lib/music/music-cover";

const YEAR_SEC = 365 * 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Album covers from our own address. The Cover Art Archive answers through two
 * slow redirects and without cache headers; behind this route a cover is fetched
 * once, and its colours can be read for the page tint.
 */
export async function GET(
	_req: Request,
	ctx: { params: Promise<{ kind: string; id: string; file: string }> },
) {
	const source = coverArchiveUrl(await ctx.params);
	if (!source) return new Response(null, { status: 404 });
	let upstream: Response;
	try {
		upstream = await fetch(source, {
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
			cache: "no-store",
		});
	} catch (error) {
		console.warn("[music-cover] archive unavailable", error);
		return new Response(null, {
			status: 502,
			headers: { "Cache-Control": "no-store" },
		});
	}
	const type = upstream.headers.get("content-type") ?? "";
	const isMissing = upstream.status === 404;
	const size = Number(upstream.headers.get("content-length") ?? 0);
	if (!upstream.ok || !type.startsWith("image/") || size > MAX_BYTES) {
		return new Response(null, {
			status: isMissing ? 404 : 502,
			// A cover can be added later, so "none yet" is only kept for a day.
			headers: {
				"Cache-Control": isMissing ? "public, max-age=86400" : "no-store",
			},
		});
	}
	return new Response(upstream.body, {
		headers: {
			"Content-Type": type,
			"Cache-Control": `public, max-age=${YEAR_SEC}, s-maxage=${YEAR_SEC}, immutable`,
			"X-Content-Type-Options": "nosniff",
		},
	});
}
