/**
 * Routes whose sticky header (`HomeStickyChrome`) lives in the `(app)` layout
 * instead of each page, so switching Movies · Games · Community keeps the same
 * header mounted rather than tearing it down and painting a skeleton header.
 */
export function isPersistentLobbyChromePath(pathname: string): boolean {
	const path = pathname.split("?")[0] ?? pathname;
	return (
		path === "/home" ||
		path.startsWith("/home/") ||
		path === "/games" ||
		path.startsWith("/games/") ||
		path === "/music" ||
		path.startsWith("/music/")
	);
}
