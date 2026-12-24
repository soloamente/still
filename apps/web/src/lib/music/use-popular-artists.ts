"use client";

import { useMusicResource } from "./music-client";
import type { ArtistCard } from "./music-types";

const SHOWN = 5;

/** One row of artists for the People tab, before anything is typed. */
export function usePopularArtists(isEnabled: boolean) {
	const { data, status } = useMusicResource<ArtistCard[]>(
		isEnabled ? "artists/popular" : null,
	);
	return {
		artists: isEnabled ? (data?.slice(0, SHOWN) ?? NOBODY) : NOBODY,
		isLoading: isEnabled && !data && status !== "error",
	};
}

const NOBODY: ArtistCard[] = [];
