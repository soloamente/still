export type SavedSection = "watchlist" | "wishlist" | "quotes";

export function parseSavedSection(
	raw: string | null | undefined,
): SavedSection {
	if (raw === "wishlist" || raw === "quotes") return raw;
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
