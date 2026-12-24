/** TMDb still path → absolute poster URL (feed thumbs, review cards, activity rows). */
export function tmdbPosterUrlFromPath(
	path: string | null | undefined,
	size: "w92" | "w185" | "w342" | "w500" | "w780" = "w185",
): string | null {
	if (!path?.length) return null;
	// Custom list covers and other absolute URLs must not get a TMDb prefix.
	if (/^https?:\/\//i.test(path)) return path;
	const fragment = path.startsWith("/") ? path : `/${path}`;
	return `https://image.tmdb.org/t/p/${size}${fragment}`;
}

/**
 * True when `src` is already served from TMDb's CDN.
 * Skip Vercel `/_next/image` for these — TMDb already ships sized JPEGs; re-encoding
 * drives Image Optimization transformations + cache-write units and Edge Requests.
 */
export function isTmdbCdnUrl(src: string | null | undefined): boolean {
	if (!src?.length) return false;
	// Relative / same-origin paths must not inherit a TMDb base URL.
	if (!/^https?:\/\//i.test(src)) return false;
	try {
		return new URL(src).hostname === "image.tmdb.org";
	} catch {
		return false;
	}
}

/**
 * TMDb images load in CORS mode so the page stays readable to a canvas (the liquid-glass
 * Sweep snapshots the page). TMDb only sends `Access-Control-Allow-Origin` to requests that
 * carry an `Origin`, and its responses don't `Vary: Origin`: a copy cached by a plain load
 * would then be refused to a CORS load and the image would not show at all. So a CORS load
 * gets its own URL (`?cors`), a cache entry of its own. Pair `src={tmdbCorsSrc(x)}` with
 * `crossOrigin={tmdbCrossOrigin(x)}`; other hosts pass through untouched (one without CORS
 * headers would fail to load in CORS mode).
 */
export function tmdbCorsSrc<T extends string | null | undefined>(src: T): T {
	if (!isTmdbCdnUrl(src)) return src;
	const url = new URL(src as string);
	if (url.searchParams.has("cors")) return src;
	url.searchParams.set("cors", "");
	return url
		.toString()
		.replace(/cors=$/, "cors")
		.replace(/cors=&/, "cors&") as T;
}

/** `crossOrigin` to pair with {@link tmdbCorsSrc}. */
export function tmdbCrossOrigin(
	src: string | null | undefined,
): "anonymous" | undefined {
	return isTmdbCdnUrl(src) ? "anonymous" : undefined;
}
