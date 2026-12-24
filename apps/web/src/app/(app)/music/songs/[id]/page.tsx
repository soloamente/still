import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { SongDetailView } from "@/components/music/song-detail-view";
import { fetchSongServer } from "@/lib/music/fetch-music-server";
import { musicMetadata } from "@/lib/music/music-metadata";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	const detail = await fetchSongServer(id).catch(() => null);
	if (!detail) return { title: "Song" };
	const { song, album } = detail;
	return musicMetadata({
		path: `/music/songs/${song.id}`,
		title: `${song.title} by ${song.artistName}`,
		description: `${album ? `From ${album.title}. ` : ""}Hear a preview, rate it and see what people wrote on Sense.`,
		coverUrl: album?.coverUrl ?? null,
		requestHeaders: await headers(),
	});
}

export default async function SongPage({ params }: Props) {
	const { id } = await params;
	const detail = await fetchSongServer(id);
	if (!detail) notFound();
	// The same song under the id it is kept by.
	if (detail.song.id !== id) redirect(`/music/songs/${detail.song.id}`);
	return <SongDetailView key={detail.song.id} detail={detail} />;
}
