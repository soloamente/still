import {
	buildHomeHrefFromPersisted,
	type HomeLobbyPersisted,
} from "@/lib/home-lobby-persist";

export type HomeCatalogueMedia = "films" | "shows";

/**
 * Restores Films or Shows from that side's own persisted slot.
 * The top browse rail copies the current sort across; this pill must not.
 */
export function buildCatalogueMediaHref(
	media: HomeCatalogueMedia,
	persisted: HomeLobbyPersisted,
): string {
	return buildHomeHrefFromPersisted(
		persisted,
		media === "shows" ? "tv" : "movies",
	);
}
