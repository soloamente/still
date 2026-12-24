"use client";

import Link from "next/link";
import { useState } from "react";

import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { HeroSleeve } from "@/components/music/hero-sleeve";
import {
	MusicActions,
	useSignedInAction,
} from "@/components/music/music-actions";
import {
	DetailColumns,
	DetailFacts,
	ListenSection,
	MoreByArtist,
	SectionTitle,
	SongAlbumSection,
} from "@/components/music/music-detail-sections";
import {
	MusicDetailShell,
	MusicHero,
} from "@/components/music/music-detail-shell";
import { MusicDetailTopBar } from "@/components/music/music-detail-top-bar";
import { MusicNotes } from "@/components/music/music-notes";
import { useMusicQuickLog } from "@/components/music/music-quick-log-sheet";
import { useMusicResource } from "@/lib/music/music-client";
import { formatTrackLength, releaseYear } from "@/lib/music/music-format";
import type { AlbumPreviews, SongDetail } from "@/lib/music/music-types";
import { playSongPreview } from "@/lib/music/preview-player";
import { useListingDetailScrollReset } from "@/lib/use-listing-detail-scroll-reset";

const LINK_CLASS =
	"rounded-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:text-foreground";

export function SongDetailView({ detail }: { detail: SongDetail }) {
	const { song, album, community, viewer } = detail;
	const [log, setLog] = useState(viewer.log);
	const previews = useMusicResource<AlbumPreviews>(`songs/${song.id}/previews`);
	const whenSignedIn = useSignedInAction();
	const openQuickLog = useMusicQuickLog((state) => state.open);
	useListingDetailScrollReset({ listingId: song.id, view: "song" });

	const coverUrl = album?.coverUrl ?? null;
	const quickLog = {
		target: { songId: song.id },
		title: song.title,
		artistName: song.artistName,
		coverUrl,
		log,
		synced: {
			isFavorite: viewer.isSyncedFavorite,
			libraryOn: viewer.libraryOn,
		},
		averageRating: community.averageRating,
	};

	return (
		<MusicDetailShell
			coverUrl={coverUrl}
			header={<MusicDetailTopBar title={song.title} />}
			hero={
				<MusicHero
					media={
						<HeroSleeve
							id={song.id}
							kind="song"
							title={song.title}
							coverUrl={coverUrl}
							play={() =>
								playSongPreview({
									...song,
									coverUrl,
									albumId: album?.id ?? null,
								})
							}
						/>
					}
					title={song.title}
					byline={
						song.artistId ? (
							<Link
								href={`/music/artists/${song.artistId}`}
								className={LINK_CLASS}
							>
								{song.artistName}
							</Link>
						) : (
							song.artistName
						)
					}
					facts={[
						"Song",
						formatTrackLength(song.lengthMs),
						releaseYear(album?.releaseDate),
						previews.data?.songs[0]?.isExplicit ? "Explicit" : null,
					]}
					actions={<MusicActions quickLog={quickLog} onLogChange={setLog} />}
					rating={
						<MovieDetailCommunityRatingHero
							variant="compact"
							communityAverage={community.averageRating}
							communityRatingsCount={community.ratingsCount}
						/>
					}
				/>
			}
		>
			<DetailColumns
				aside={
					<>
						<ListenSection
							previews={previews.data}
							title={song.title}
							artistName={song.artistName}
							what="song"
						/>
						<DetailFacts
							album={album}
							listenersCount={community.listenersCount}
						/>
					</>
				}
			>
				{album ? (
					<SongAlbumSection
						album={album}
						songId={song.id}
						songLog={log}
						onSongLogChange={setLog}
					/>
				) : null}
				<section aria-label="Notes">
					<SectionTitle>Notes</SectionTitle>
					<MusicNotes
						key={`${log?.id}-${log?.note}-${log?.visibility}`}
						target={{ songId: song.id }}
						onWrite={() =>
							whenSignedIn(() =>
								openQuickLog({ ...quickLog, onChange: setLog }),
							)
						}
					/>
				</section>
			</DetailColumns>
			<MoreByArtist
				artistId={song.artistId}
				artistName={song.artistName}
				exceptAlbumId={album?.id ?? null}
			/>
		</MusicDetailShell>
	);
}
