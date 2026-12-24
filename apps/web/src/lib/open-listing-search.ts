import { useCatalogSearchDialog } from "@/lib/catalog-search-dialog-store";
import type { SearchTag } from "@/lib/search-query-tags";

/** Opens search on films or shows, already filtered by one thing from a detail page. */
export function openListingSearch(
	listingKind: "movie" | "tv",
	tag: SearchTag,
): void {
	useCatalogSearchDialog.getState().requestOpenWithSeed({
		listingKind,
		tags: [{ kind: "media", listingKind }, tag],
	});
}
