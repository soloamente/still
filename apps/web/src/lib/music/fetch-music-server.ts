import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { stillApiOrigin } from "@/lib/still-api-origin";
import type { AlbumDetail, ArtistDetail, SongDetail } from "./music-types";

/** Null when the title doesn't exist; throws when the catalogue can't be reached. */
async function fetchMusic<T>(path: string): Promise<T | null> {
	const jar = await cookies();
	const res = await fetch(`${stillApiOrigin()}/api/music/${path}`, {
		headers: { cookie: jar.toString() },
		cache: "no-store",
	});
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`music ${path} ${res.status}`);
	return (await res.json()) as T;
}

export const fetchAlbumServer = cache((id: string) =>
	fetchMusic<AlbumDetail>(`albums/${encodeURIComponent(id)}`),
);
export const fetchSongServer = cache((id: string) =>
	fetchMusic<SongDetail>(`songs/${encodeURIComponent(id)}`),
);
export const fetchArtistServer = cache((id: string) =>
	fetchMusic<ArtistDetail>(`artists/${encodeURIComponent(id)}`),
);
