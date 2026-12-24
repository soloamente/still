import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { ArtistView } from "@/components/music/artist-view";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { resolveViewerRegion } from "@/lib/listing-answers";
import { fetchArtistServer } from "@/lib/music/fetch-music-server";
import { musicMetadata } from "@/lib/music/music-metadata";
import { readCatalogTmdbWatchRegionPref } from "@/lib/profile-preferences";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	const artist = await fetchArtistServer(id).catch(() => null);
	if (!artist) return { title: "Artist" };
	return musicMetadata({
		path: `/music/artists/${artist.id}`,
		title: artist.name,
		description: `Albums, singles, live records and videos by ${artist.name} on Sense.`,
		coverUrl: artist.albums[0]?.coverUrl ?? null,
		requestHeaders: await headers(),
	});
}

export default async function ArtistPage({ params }: Props) {
	const { id } = await params;
	const [artist, requestHeaders, me] = await Promise.all([
		fetchArtistServer(id),
		headers(),
		fetchMeProfile(),
	]);
	if (!artist) notFound();
	const saved = readCatalogTmdbWatchRegionPref(
		me === PROFILE_FETCH_FAILED ? null : (me?.preferences ?? null),
	);
	const { region } = resolveViewerRegion(saved, requestHeaders);
	return <ArtistView key={artist.id} artist={artist} region={region} />;
}
