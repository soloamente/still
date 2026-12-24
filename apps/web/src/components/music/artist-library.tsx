"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { CoverImage } from "@/components/music/album-sleeve";
import { SectionTitle } from "@/components/music/music-detail-sections";
import { SyncedMark } from "@/components/music/synced-mark";
import { authClient } from "@/lib/auth-client";
import { useMusicResource } from "@/lib/music/music-client";
import type { ArtistLibrary } from "@/lib/music/music-types";
import { useOpenSong } from "@/lib/music/use-open-song";

const FIRST_SONGS = 6;

const countOf = (count: number, one: string, many: string) =>
	`${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

function LibrarySongRow({ song }: { song: ArtistLibrary["songs"][number] }) {
	const { open, isOpening } = useOpenSong(song);

	return (
		<li className="relative flex min-w-0 items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors duration-150 [@media(hover:hover)]:hover:bg-background/60">
			<button
				type="button"
				aria-label={`Open ${song.title}`}
				aria-busy={isOpening || undefined}
				disabled={isOpening}
				onClick={() => void open()}
				className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset"
			/>
			<span
				className={cn(
					"pointer-events-none size-10 shrink-0 overflow-hidden rounded-lg transition-opacity duration-150",
					isOpening && "opacity-50",
				)}
			>
				<CoverImage coverUrl={song.coverUrl} size={250} />
			</span>
			<div className="pointer-events-none min-w-0 flex-1">
				<p className="truncate font-medium text-foreground">{song.title}</p>
				<p className="truncate text-muted-foreground text-sm">
					{song.albumTitle}
				</p>
			</div>
			<span className="pointer-events-none relative flex shrink-0 items-center gap-2.5">
				<SyncedMark
					provider={song.provider}
					title={song.title}
					isFavorite={song.isFavorite}
				/>
			</span>
		</li>
	);
}

/** Songs by this artist in the viewer's connected library, favorites first. */
export function ArtistLibrarySection({ artistId }: { artistId: string }) {
	const { data: session } = authClient.useSession();
	const { data } = useMusicResource<ArtistLibrary>(
		session?.user ? `me/artists/${artistId}/songs` : null,
	);
	const [isLong, setIsLong] = useState(false);
	if (!data?.songs.length) return null;
	const songs = isLong ? data.songs : data.songs.slice(0, FIRST_SONGS);

	return (
		<section aria-label="In your library">
			<div className="mb-3 px-4">
				<SectionTitle className="mb-0">In your library</SectionTitle>
				<p className="mt-1 text-muted-foreground text-sm tabular-nums">
					{[
						countOf(data.count, "song", "songs"),
						data.favorites
							? countOf(data.favorites, "favorite", "favorites")
							: null,
					]
						.filter(Boolean)
						.join(" · ")}
				</p>
			</div>
			<ul className="grid gap-x-4 px-1.5 md:grid-cols-2">
				{songs.map((song) => (
					<LibrarySongRow
						key={`${song.provider}-${song.externalId}`}
						song={song}
					/>
				))}
			</ul>
			{!isLong && data.songs.length > FIRST_SONGS ? (
				<button
					type="button"
					onClick={() => setIsLong(true)}
					className="mt-2 ml-4 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-background px-4 font-medium text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					Show {data.songs.length} songs
				</button>
			) : null}
		</section>
	);
}
