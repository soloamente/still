"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { HeroSleeve } from "@/components/music/hero-sleeve";
import { LoadFailure } from "@/components/music/load-failure";
import {
	MusicActions,
	useSignedInAction,
} from "@/components/music/music-actions";
import { LogoCredit } from "@/components/music/music-credits";
import {
	DetailColumns,
	DetailFacts,
	ListenSection,
	MoreByArtist,
	SectionTitle,
} from "@/components/music/music-detail-sections";
import {
	MusicDetailShell,
	MusicHero,
} from "@/components/music/music-detail-shell";
import { MusicDetailTopBar } from "@/components/music/music-detail-top-bar";
import { MusicNotes } from "@/components/music/music-notes";
import { useMusicQuickLog } from "@/components/music/music-quick-log-sheet";
import { TrackList } from "@/components/music/track-list";
import { useMusicResource } from "@/lib/music/music-client";
import { formatAlbumLength, formatReleaseDate } from "@/lib/music/music-format";
import type {
	AlbumDetail,
	AlbumPreviews,
	MusicLog,
} from "@/lib/music/music-types";
import { playAlbumPreview } from "@/lib/music/preview-player";
import { useListingDetailScrollReset } from "@/lib/use-listing-detail-scroll-reset";

type AlbumTab = "album" | "community";

const TABS: { id: AlbumTab; label: string }[] = [
	{ id: "album", label: "Album" },
	{ id: "community", label: "Community" },
];

const COLUMN_CLASS = "mx-auto w-full max-w-3xl pb-6";

function AlbumByline({ album }: { album: AlbumDetail["album"] }) {
	if (album.artists.length === 0) return album.artistName;
	return album.artists.map(({ mbid, name, join }) => (
		<Fragment key={mbid}>
			<Link
				href={`/music/artists/${mbid}`}
				className="rounded-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:text-foreground"
			>
				{name}
			</Link>
			{join}
		</Fragment>
	));
}

export function AlbumDetailView({ detail }: { detail: AlbumDetail }) {
	const { album, tracks, community, viewer } = detail;
	const router = useRouter();
	const [tab, setTab] = useState<AlbumTab>("album");
	const [log, setLog] = useState(viewer.log);
	const [isSaved, setIsSaved] = useState(viewer.isSaved);
	const [trackLogs, setTrackLogs] = useState(viewer.trackLogs);
	const previews = useMusicResource<AlbumPreviews>(
		`albums/${album.id}/previews`,
	);
	const whenSignedIn = useSignedInAction();
	const openQuickLog = useMusicQuickLog((state) => state.open);
	useListingDetailScrollReset({ listingId: album.id, view: tab });

	const quickLog = {
		target: { albumId: album.id },
		title: album.title,
		artistName: album.artistName,
		coverUrl: album.coverUrl,
		log,
		synced: { isFavorite: false, libraryOn: viewer.libraryOn },
		averageRating: community.averageRating,
	};
	const changeLog = (next: MusicLog | null) => {
		setLog(next);
		// Logging an album takes it off Listen later.
		if (next) setIsSaved(false);
	};
	const changeTrackLog = (songId: string, next: MusicLog | null) =>
		setTrackLogs((prev) => [
			...prev.filter((entry) => entry.songId !== songId),
			...(next
				? [{ songId, logId: next.id, rating: next.rating, liked: next.liked }]
				: []),
		]);

	return (
		<MusicDetailShell
			coverUrl={album.coverUrl}
			credits={tab === "album" ? <LogoCredit mark={album.logo} /> : null}
			header={
				<MusicDetailTopBar
					title={album.title}
					tabs={TABS}
					tab={tab}
					onTabChange={setTab}
				/>
			}
			hero={
				tab === "album" ? (
					<MusicHero
						media={
							<HeroSleeve
								id={album.id}
								kind="album"
								title={album.title}
								coverUrl={album.coverUrl}
								play={() => playAlbumPreview(album, tracks)}
							/>
						}
						title={album.title}
						mark={album.logo}
						byline={<AlbumByline album={album} />}
						facts={[
							[album.type, ...album.secondaryTypes].filter(Boolean).join(", "),
							formatReleaseDate(album.releaseDate),
							album.trackCount
								? `${album.trackCount} ${album.trackCount === 1 ? "track" : "tracks"}`
								: null,
							formatAlbumLength(album.durationMs),
						]}
						actions={
							<MusicActions
								quickLog={quickLog}
								onLogChange={changeLog}
								saved={{
									albumId: album.id,
									isSaved,
									onChange: setIsSaved,
								}}
							/>
						}
						rating={
							<MovieDetailCommunityRatingHero
								variant="compact"
								communityAverage={community.averageRating}
								communityRatingsCount={community.ratingsCount}
							/>
						}
					/>
				) : null
			}
		>
			{tab === "album" ? (
				<>
					<DetailColumns
						aside={
							<>
								<ListenSection
									previews={previews.data}
									links={album.links}
									title={album.title}
									artistName={album.artistName}
									what="album"
								/>
								<DetailFacts
									album={album}
									label={album.label}
									listenersCount={community.listenersCount}
								/>
							</>
						}
					>
						<section aria-label="Tracks">
							<SectionTitle>Tracks</SectionTitle>
							{detail.tracksFailed ? (
								<LoadFailure what="tracks" onRetry={() => router.refresh()} />
							) : tracks.length === 0 ? (
								<p className="py-10 text-center text-muted-foreground text-sm">
									No track list yet
								</p>
							) : (
								<TrackList
									album={album}
									tracks={tracks}
									previews={previews.data}
									trackLogs={trackLogs}
									syncedFavorites={viewer.syncedFavorites}
									librarySongs={viewer.librarySongs}
									onLogChange={changeTrackLog}
								/>
							)}
						</section>
					</DetailColumns>
					<MoreByArtist
						artistId={album.artistId}
						artistName={album.artistName}
						exceptAlbumId={album.id}
					/>
				</>
			) : null}
			{tab === "community" ? (
				<div className={`${COLUMN_CLASS} pt-10`}>
					<h2 className="mb-5 font-semibold text-2xl text-foreground tracking-tight">
						Notes
					</h2>
					<MusicNotes
						key={`${log?.id}-${log?.note}-${log?.visibility}`}
						target={{ albumId: album.id }}
						onWrite={() =>
							whenSignedIn(() =>
								openQuickLog({ ...quickLog, onChange: changeLog }),
							)
						}
					/>
				</div>
			) : null}
		</MusicDetailShell>
	);
}
