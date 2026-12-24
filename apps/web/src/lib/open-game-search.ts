import { useCatalogSearchDialog } from "@/lib/catalog-search-dialog-store";
import type { GameFacetKind, SearchTag } from "@/lib/search-query-tags";

/** Opens search on Games, already filtered by one tag from a game page. */
function openGameSearch(tag: SearchTag): void {
	useCatalogSearchDialog.getState().requestOpenWithSeed({
		listingKind: "game",
		tags: [{ kind: "media", listingKind: "game" }, tag],
	});
}

export function openGameCompanySearch(company: {
	id: number;
	name: string;
	logoUrl: string | null;
}): void {
	openGameSearch({
		kind: "studio",
		id: company.id,
		name: company.name,
		logoUrl: company.logoUrl,
		catalogue: "game",
	});
}

export function openGameFacetSearch(facet: GameFacetKind, name: string): void {
	openGameSearch({ kind: "gameFacet", facet, name });
}
