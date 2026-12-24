"use client";

import { buttonVariants } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import {
	ALBUM_GRID_CLASS,
	AlbumGrid,
	AlbumSkeletons,
} from "@/components/music/album-grid";
import { CoverImage } from "@/components/music/album-sleeve";
import { ListenLinks } from "@/components/music/listen-links";
import { LoadFailure } from "@/components/music/load-failure";
import { MusicFacetBadge } from "@/components/music/music-facet-badge";
import { TrackList } from "@/components/music/track-list";
import { useMusicResource } from "@/lib/music/music-client";
import { listenLinks, releaseYear } from "@/lib/music/music-format";
import type {
	AlbumCard,
	AlbumDetail,
	AlbumPreviews,
	ArtistDetail,
	MusicLog,
	TrackLog,
} from "@/lib/music/music-types";

/** Holds every compilation, so "more by" would mean nothing. */
const VARIOUS_ARTISTS = "89ad4ac3-39f7-470e-963a-56509c546377";
const MORE_MAX = 6;

export function SectionTitle({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<h2
			className={cn(
				"mb-4 font-semibold text-2xl text-foreground tracking-tight",
				className,
			)}
		>
			{children}
		</h2>
	);
}

/** The music on the left; where to hear it and what is known on the right. */
export function DetailColumns({
	children,
	aside,
}: {
	children: ReactNode;
	aside: ReactNode;
}) {
	return (
		<div className="mx-auto grid w-full max-w-6xl gap-x-12 gap-y-12 pb-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="flex min-w-0 flex-col gap-12">{children}</div>
			<aside className="flex min-w-0 flex-col gap-10">{aside}</aside>
		</div>
	);
}

export function ListenSection({
	previews,
	links = [],
	title,
	artistName,
	what,
}: {
	/** They bring the Apple Music link. */
	previews: AlbumPreviews | null;
	links?: string[];
	title: string;
	artistName: string;
	what: "album" | "song";
}) {
	return (
		<section aria-label="Listen">
			<SectionTitle>Listen</SectionTitle>
			<ListenLinks
				what={what}
				className="lg:grid-cols-1"
				links={listenLinks(links, title, artistName, previews?.appleMusicUrl)}
			/>
		</section>
	);
}

const countLabel = (count: number | null | undefined) =>
	count
		? count.toLocaleString("en-US", {
				notation: "compact",
				maximumFractionDigits: 1,
			})
		: null;

/** Only what the top of the page doesn't already say. */
export function DetailFacts({
	album,
	label,
	listenersCount,
}: {
	album: AlbumCard | null;
	label?: string | null;
	listenersCount: number;
}) {
	const genres = album?.genres ?? [];
	const badges = [
		{ name: "Genres", facet: "genre" as const, values: genres },
		{ name: "Label", facet: "label" as const, values: label ? [label] : [] },
	].filter(({ values }) => values.length > 0);
	const facts = [
		{
			name: "Album plays on ListenBrainz",
			value: countLabel(album?.listenCount),
		},
		{ name: "In diaries on Sense", value: countLabel(listenersCount) },
	].filter((fact) => fact.value);
	if (facts.length + badges.length === 0) return null;
	return (
		<section aria-label="Details">
			<SectionTitle>Details</SectionTitle>
			<dl className="flex flex-col gap-4">
				{badges.map(({ name, facet, values }) => (
					<div key={name}>
						<dt className="mb-1.5 text-muted-foreground text-sm">{name}</dt>
						<dd className="flex flex-wrap gap-2">
							{values.map((value) => (
								<MusicFacetBadge key={value} facet={facet} name={value} />
							))}
						</dd>
					</div>
				))}
				{facts.map(({ name, value }) => (
					<div key={name}>
						<dt className="text-muted-foreground text-sm">{name}</dt>
						<dd className="text-pretty font-medium text-foreground tabular-nums">
							{value}
						</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

/** The rest of the album a song is on, with the song itself marked. */
export function SongAlbumSection({
	album,
	songId,
	songLog,
	onSongLogChange,
}: {
	album: AlbumCard;
	songId: string;
	songLog: MusicLog | null;
	onSongLogChange: (log: MusicLog | null) => void;
}) {
	const { data, status, reload } = useMusicResource<AlbumDetail>(
		`albums/${album.id}`,
	);
	const previews = useMusicResource<AlbumPreviews>(
		`albums/${album.id}/previews`,
	);
	const [changed, setChanged] = useState<Record<string, MusicLog | null>>({});
	const logs: Record<string, MusicLog | null> = {
		...changed,
		[songId]: songLog,
	};
	const trackLogs: TrackLog[] = [
		...(data?.viewer.trackLogs ?? []).filter((log) => !(log.songId in logs)),
		...Object.entries(logs).flatMap(([id, log]) =>
			log
				? [{ songId: id, logId: log.id, rating: log.rating, liked: log.liked }]
				: [],
		),
	];
	return (
		<section aria-label={`On ${album.title}`}>
			<Link
				href={`/music/albums/${album.id}`}
				className="mb-4 flex w-fit max-w-full items-center gap-4 rounded-2xl pr-4 outline-none focus-visible:ring-2 focus-visible:ring-foreground"
			>
				<span className="size-16 shrink-0 overflow-hidden rounded-xl">
					<CoverImage coverUrl={album.coverUrl} size={250} />
				</span>
				<span className="min-w-0">
					<span className="block truncate font-semibold text-foreground text-xl tracking-tight">
						{album.title}
					</span>
					<span className="block truncate text-muted-foreground text-sm">
						{[album.type, releaseYear(album.releaseDate)]
							.filter(Boolean)
							.join(" · ")}
					</span>
				</span>
			</Link>
			{status === "error" || data?.tracksFailed ? (
				<LoadFailure what="the other tracks" onRetry={reload} />
			) : data ? (
				<TrackList
					album={album}
					tracks={data.tracks}
					previews={previews.data}
					trackLogs={trackLogs}
					syncedFavorites={data.viewer.syncedFavorites}
					librarySongs={data.viewer.librarySongs}
					currentSongId={songId}
					onLogChange={(id, log) =>
						id === songId
							? onSongLogChange(log)
							: setChanged((prev) => ({ ...prev, [id]: log }))
					}
				/>
			) : (
				<div aria-busy="true" className="min-h-96" />
			)}
		</section>
	);
}

/** Their most played albums, without the one on screen. */
export function MoreByArtist({
	artistId,
	artistName,
	exceptAlbumId,
}: {
	artistId: string | null;
	artistName: string;
	exceptAlbumId: string | null;
}) {
	const isOneArtist = artistId !== null && artistId !== VARIOUS_ARTISTS;
	const { data, status } = useMusicResource<ArtistDetail>(
		isOneArtist ? `artists/${artistId}` : null,
	);
	// The page is complete without it, so a failure leaves nothing behind.
	if (!isOneArtist || status === "error") return null;
	const mostPlayed = (albums: AlbumCard[] = []) =>
		albums
			.filter((album) => album.id !== exceptAlbumId && album.coverUrl)
			.sort((a, b) => (b.listenCount ?? 0) - (a.listenCount ?? 0));
	// Live albums and the like only fill what studio albums leave open.
	const albums = [
		...mostPlayed([...(data?.albums ?? []), ...(data?.eps ?? [])]),
		...mostPlayed(data?.other),
	].slice(0, MORE_MAX);
	if (data && albums.length === 0) return null;
	const name = data?.name ?? artistName;
	return (
		<section aria-label={`More by ${name}`} className="pt-12">
			<div className="mb-3 flex items-center justify-between gap-4 px-4">
				<SectionTitle className="mb-0 min-w-0 truncate">
					More by {name}
				</SectionTitle>
				<Link
					href={`/music/artists/${artistId}`}
					className={cn(
						buttonVariants({ size: "pill", variant: "secondary" }),
						"shrink-0 rounded-full",
					)}
				>
					See all
				</Link>
			</div>
			{data ? (
				<AlbumGrid albums={albums} />
			) : (
				<div className={ALBUM_GRID_CLASS} aria-busy="true">
					<AlbumSkeletons count={MORE_MAX} />
				</div>
			)}
		</section>
	);
}
