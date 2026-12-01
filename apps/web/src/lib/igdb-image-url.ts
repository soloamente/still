/**
 * True when `src` is already served from IGDB's image CDN.
 * Those URLs are pre-sized (`t_cover_big_2x`, `t_screenshot_huge`), so `next/image`
 * should load them directly instead of sending them through the optimizer.
 */
export function isIgdbCdnUrl(src: string | null | undefined): boolean {
	if (!src?.length) return false;
	if (!/^https?:\/\//i.test(src)) return false;
	try {
		return new URL(src).hostname === "images.igdb.com";
	} catch {
		return false;
	}
}

/**
 * Lobby tiles are large enough that `t_cover_big` (264px) looks soft.
 * `t_cover_big_2x` is the retina cover. Screenshots stay on their own size.
 */
export function igdbPosterDisplayUrl(src: string): string {
	if (!isIgdbCdnUrl(src)) return src;
	return src.replace(/\/t_cover_(?:small|big)\//, "/t_cover_big_2x/");
}
