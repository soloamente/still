import type { CircleReaction } from "@/lib/circle-verdict";
import { isStillApiErrorPayload } from "@/lib/still-api-error-payload";
import {
	fetchMovieTitleLogoPath,
	fetchMovieTrailer,
	fetchTvTrailer,
} from "@/lib/still-api-fetch";
import { stillApiOrigin } from "@/lib/still-api-origin";
import type { SuggestionItem } from "@/lib/suggestion-item";

type ListingMedia = "movie" | "tv";

/** Title logo for a card. Shows use their own route: their ids overlap with films. */
export async function fetchListingTitleLogoPath(
	media: ListingMedia,
	tmdbId: number,
): Promise<string | null> {
	if (media === "movie") return fetchMovieTitleLogoPath(tmdbId);
	const url = new URL(`/api/tv/${tmdbId}/title-logo`, stillApiOrigin());
	const response = await fetch(url, { credentials: "include" });
	if (!response.ok) return null;
	const data = (await response.json()) as unknown;
	if (isStillApiErrorPayload(data)) return null;
	const { logoPath } = data as { logoPath?: string | null };
	return logoPath ? logoPath : null;
}

/** What people the patron follows made of a title. Empty when signed out. */
export async function fetchCircleReactions({
	media,
	id,
}: SuggestionItem["listing"]): Promise<CircleReaction[]> {
	const url = new URL("/api/taste/circle", stillApiOrigin());
	url.searchParams.set("media", media);
	url.searchParams.set("id", String(id));
	const response = await fetch(url, { credentials: "include" });
	if (!response.ok) throw new Error(`circle ${response.status}`);
	const data = (await response.json()) as unknown;
	return Array.isArray(data) ? (data as CircleReaction[]) : [];
}

/** Trailer for a card, from the film or the show route. */
export function fetchListingTrailer(
	media: ListingMedia,
	tmdbId: number,
): Promise<{ trailerKey: string; trailerSite: string } | null> {
	return media === "movie" ? fetchMovieTrailer(tmdbId) : fetchTvTrailer(tmdbId);
}
