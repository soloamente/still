/** True on `/games` and nested game detail paths — drives header Games pill selection. */
export function isGamesRoute(pathname: string): boolean {
	const path = pathname.split("?")[0] ?? pathname;
	if (path === "/games") return true;
	return path.startsWith("/games/");
}

/** True on `/music` and everything under it. Drives the header Music pill. */
export function isMusicRoute(pathname: string): boolean {
	const path = pathname.split("?")[0] ?? pathname;
	return path === "/music" || path.startsWith("/music/");
}

/**
 * True on film and series detail paths (`/movies/…`, `/tv/…`). Those belong to
 * the header's Movies category, which otherwise only lights up on `/home`.
 */
export function isMoviesDetailRoute(pathname: string): boolean {
	const path = pathname.split("?")[0] ?? pathname;
	return path.startsWith("/movies/") || path.startsWith("/tv/");
}
