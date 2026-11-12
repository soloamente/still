/** True on `/games` and nested game detail paths — drives header Games pill selection. */
export function isGamesRoute(pathname: string): boolean {
	const path = pathname.split("?")[0] ?? pathname;
	if (path === "/games") return true;
	return path.startsWith("/games/");
}
