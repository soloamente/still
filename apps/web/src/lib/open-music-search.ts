import { useCatalogSearchDialog } from "@/lib/catalog-search-dialog-store";
import type { MusicFacetKind } from "@/lib/search-query-tags";

/** Opens search on Music, already filtered by a genre or a label. */
export function openMusicFacetSearch(
	facet: MusicFacetKind,
	name: string,
): void {
	useCatalogSearchDialog.getState().requestOpenWithSeed({
		listingKind: "music",
		tags: [{ kind: "musicFacet", facet, name }],
	});
}
