"use client";

import { useState } from "react";

import { LoadFailure } from "@/components/music/load-failure";
import { SectionTitle } from "@/components/music/music-detail-sections";
import { startPreview } from "@/components/music/preview-button";
import { TrackRow } from "@/components/music/track-list";
import { useMusicResource } from "@/lib/music/music-client";
import { formatPlays } from "@/lib/music/music-format";
import type {
	ArtistTopSongs,
	MusicLog,
	TrackLog,
} from "@/lib/music/music-types";
import { playSongPreview } from "@/lib/music/preview-player";

const FIRST_ROWS = 5;
const SKELETONS = [0, 1, 2, 3, 4];

const toTrackLog = (songId: string, log: MusicLog | null): TrackLog | null =>
	log && { songId, logId: log.id, rating: log.rating, liked: log.liked };

export function ArtistTopSongsSection({ artistId }: { artistId: string }) {
	const { data, status, reload } = useMusicResource<ArtistTopSongs>(
		`artists/${artistId}/top-songs`,
	);
	const [changed, setChanged] = useState<Record<string, MusicLog | null>>({});
	const [isLong, setIsLong] = useState(false);
	if (data?.songs.length === 0) return null;
	const songs = data?.songs.slice(0, isLong ? undefined : FIRST_ROWS) ?? [];

	return (
		<section aria-label="Top songs" aria-busy={status === "loading"}>
			<SectionTitle className="mb-3 px-4">Top songs</SectionTitle>
			{status === "error" ? (
				<LoadFailure what="top songs" onRetry={reload} />
			) : !data ? (
				<div aria-hidden className="flex flex-col gap-2 px-1.5">
					{SKELETONS.map((slot) => (
						<div
							key={slot}
							className="h-[3.25rem] animate-pulse rounded-2xl bg-background/50 motion-reduce:animate-none"
						/>
					))}
				</div>
			) : (
				<div className="px-1.5">
					<ol>
						{songs.map((song, index) => (
							<TrackRow
								key={song.id}
								song={{ ...song, songId: song.id }}
								position={index + 1}
								detail={song.albumTitle}
								detailHref={
									song.albumId ? `/music/albums/${song.albumId}` : null
								}
								trailing={formatPlays(song.listenCount)}
								log={
									song.id in changed
										? toTrackLog(song.id, changed[song.id] ?? null)
										: (data.viewer.trackLogs.find(
												({ songId }) => songId === song.id,
											) ?? null)
								}
								isSyncedFavorite={data.viewer.syncedFavorites.includes(song.id)}
								libraryOn={
									data.viewer.librarySongs.find(
										({ songId }) => songId === song.id,
									)?.provider ?? null
								}
								onPlay={() => startPreview(() => playSongPreview(song))}
								onLogChange={(songId, next) =>
									setChanged((all) => ({ ...all, [songId]: next }))
								}
							/>
						))}
					</ol>
					{!isLong && data.songs.length > FIRST_ROWS ? (
						<button
							type="button"
							onClick={() => setIsLong(true)}
							className="mt-2 ml-2.5 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-background px-4 font-medium text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
						>
							Show all {data.songs.length} songs
						</button>
					) : null}
				</div>
			)}
		</section>
	);
}
