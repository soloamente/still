import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { AlbumDetailView } from "@/components/music/album-detail-view";
import { serializeJsonLd } from "@/lib/game-page-seo";
import { fetchAlbumServer } from "@/lib/music/fetch-music-server";
import { releaseYear } from "@/lib/music/music-format";
import { musicMetadata } from "@/lib/music/music-metadata";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	const detail = await fetchAlbumServer(id).catch(() => null);
	if (!detail) return { title: "Album" };
	const { album } = detail;
	const year = releaseYear(album.releaseDate);
	return musicMetadata({
		path: `/music/albums/${album.id}`,
		title: `${album.title} by ${album.artistName}`,
		description: `${album.type ?? "Album"} by ${album.artistName}${year ? `, ${year}` : ""}. Rate it track by track on Sense.`,
		coverUrl: album.coverUrl,
		requestHeaders: await headers(),
	});
}

export default async function AlbumPage({ params }: Props) {
	const { id } = await params;
	const detail = await fetchAlbumServer(id);
	if (!detail) notFound();
	const { album } = detail;
	// The same album under the id it is kept by.
	if (album.id !== id) redirect(`/music/albums/${album.id}`);
	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "MusicAlbum",
		name: album.title,
		byArtist: { "@type": "MusicGroup", name: album.artistName },
		datePublished: album.releaseDate ?? undefined,
		numTracks: album.trackCount ?? undefined,
		genre: album.genres,
	};
	return (
		<>
			<script
				type="application/ld+json"
				// biome-ignore lint/security/noDangerouslySetInnerHtml: JSON with `<` escaped by serializeJsonLd
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
			/>
			<AlbumDetailView key={album.id} detail={detail} />
		</>
	);
}
