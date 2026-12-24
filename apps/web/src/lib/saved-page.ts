export type SavedSection =
	| "watchlist"
	| "wishlist"
	| "listen-later"
	| "lists"
	| "quotes";

export function parseSavedSection(
	raw: string | null | undefined,
): SavedSection {
	if (
		raw === "wishlist" ||
		raw === "listen-later" ||
		raw === "lists" ||
		raw === "quotes"
	) {
		return raw;
	}
	return "watchlist";
}

function withSection(section: SavedSection, params: URLSearchParams): string {
	// `section` leads the query so legacy redirects match Saved lobby URLs.
	const next = new URLSearchParams();
	next.set("section", section);
	for (const [key, value] of params.entries()) {
		if (key !== "section") next.append(key, value);
	}
	return `/saved?${next.toString()}`;
}

export function legacyWatchlistRedirect(params: URLSearchParams): string {
	return withSection("watchlist", params);
}

export function legacyQuotesRedirect(params: URLSearchParams): string {
	return withSection("quotes", params);
}

/**
 * Lists chips build `/lists?…` hrefs. Inside `/saved` the same query lands on the
 * Lists section instead, so the chips never navigate the patron off Saved.
 */
export function listsLobbyHrefForPath(
	listsHref: string,
	pathname: string | null,
): string {
	if (!pathname?.startsWith("/saved")) return listsHref;
	const query = listsHref.split("?")[1] ?? "";
	return withSection("lists", new URLSearchParams(query));
}
