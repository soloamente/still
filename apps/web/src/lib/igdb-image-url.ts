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

/**
 * Full-bleed hero art: IGDB's `t_screenshot_huge` is only 1280px wide and goes
 * soft on wide screens. `t_1080p` fits the art in 1920×1080 (covers come back
 * 1080px tall). Upgrades screenshots and covers, including URLs cached at the old size.
 */
export function igdbHeroArtUrl(src: string): string {
	if (!isIgdbCdnUrl(src)) return src;
	return src.replace(
		/\/t_(?:screenshot_(?:med|big|huge)|cover_(?:small|big|big_2x)|720p)\//,
		"/t_1080p/",
	);
}

/** Both sizes a wide suggestion card asks for. Other hosts come as they are. */
export function igdbCardArt(
	src: string | null,
): { small: string; large: string | null } | null {
	if (!src) return null;
	const large = igdbHeroArtUrl(src);
	const small = large.replace("/t_1080p/", "/t_720p/");
	return { small, large: small === large ? null : large };
}

/** Steam store CDN art (screenshots, capsules) — pre-sized like IGDB, and not an optimizer host. */
export function isSteamCdnUrl(src: string | null | undefined): boolean {
	if (!src?.length || !/^https?:\/\//i.test(src)) return false;
	try {
		const host = new URL(src).hostname;
		return host === "steamstatic.com" || host.endsWith(".steamstatic.com");
	} catch {
		return false;
	}
}
