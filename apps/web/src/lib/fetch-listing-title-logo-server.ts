import "server-only";

import { cache } from "react";
import { serverApi } from "@/lib/server-api";
import { tmdbLogoUrlFromPath } from "@/lib/tmdb-logo-url";

/**
 * TMDb title-logo URL for the film/TV detail hero, or null (wordmark fallback).
 * TV must use the show route — TMDb movie and TV ids overlap.
 */
export const fetchListingTitleLogoUrlServer = cache(
	async (listingKind: "movie" | "tv", id: string): Promise<string | null> => {
		try {
			const api = await serverApi();
			const res =
				listingKind === "tv"
					? await api.api.tv({ id })["title-logo"].get()
					: await api.api.movies({ id })["title-logo"].get();
			const logoPath = (res.data as { logoPath?: string | null } | null)
				?.logoPath;
			// Original: the lockup is ~34rem wide (2x on HiDPI), w500 upscaled soft.
			return tmdbLogoUrlFromPath(logoPath, "original");
		} catch {
			return null;
		}
	},
);
