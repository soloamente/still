"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { AlbumSleeve } from "@/components/music/album-sleeve";
import { LibraryMark } from "@/components/music/library-mark";
import { ListenLaterMark } from "@/components/music/music-marks";
import {
	PreviewButton,
	usePreviewView,
} from "@/components/music/preview-button";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { releaseYear, statusLabel } from "@/lib/music/music-format";
import type {
	AlbumCard,
	MusicLogStatus,
	MusicProvider,
} from "@/lib/music/music-types";
import { playAlbumPreview } from "@/lib/music/preview-player";

export type AlbumTileState = {
	rating?: number | null;
	status?: MusicLogStatus | null;
	isSaved?: boolean;
	isFavorite?: boolean;
	/** The connected service that has it in the library. */
	libraryOn?: MusicProvider;
};

const COVER_LINK_CLASS =
	"block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** One album: its sleeve, then the names a cover often leaves out. */
export function AlbumTile({
	album,
	state,
	detail,
	withType = false,
	priority = false,
}: {
	album: AlbumCard;
	/** What the viewer did with it. */
	state?: AlbumTileState;
	/** After the artist; the year by default. */
	detail?: string | null;
	/** Puts "EP" or "Single" before the year. */
	withType?: boolean;
	priority?: boolean;
}) {
	const view = usePreviewView(album.id, "album");
	const year = releaseYear(album.releaseDate);
	const line =
		detail !== undefined
			? detail
			: withType
				? [album.type, year].filter(Boolean).join(" · ")
				: year;
	const mark =
		state?.rating != null
			? formatStoredLogRatingDisplay(state.rating)
			: statusLabel(state?.status);
	/** An album in the diary is in the library, unless it was dropped. */
	const isInLibrary =
		Boolean(state?.libraryOn || state?.isFavorite) ||
		(state?.status !== "shelved" &&
			(state?.rating != null || state?.status != null));

	return (
		<div className={cn("music-tile", cataloguePosterHoverShellClassName())}>
			<div className="relative">
				<Link
					href={`/music/albums/${album.id}`}
					aria-label={`${album.title} by ${album.artistName}`}
					className={COVER_LINK_CLASS}
				>
					<AlbumSleeve
						coverUrl={album.coverUrl}
						isPlaying={view === "playing"}
						priority={priority}
					/>
				</Link>
				<PreviewButton
					id={album.id}
					kind="album"
					title={album.title}
					play={() => playAlbumPreview(album)}
					className={cn(
						"absolute bottom-2 left-2 z-10 bg-black/70 text-white transition-[opacity,transform]",
						view === "idle" &&
							"[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
					)}
				/>
			</div>
			<div className="mt-2.5 flex items-start gap-2 px-0.5">
				<div className="min-w-0 flex-1">
					<p className="truncate font-medium text-foreground text-sm">
						{album.title}
					</p>
					<p className="truncate text-muted-foreground text-sm">
						{album.artistId ? (
							<Link
								href={`/music/artists/${album.artistId}`}
								className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:text-foreground"
							>
								{album.artistName}
							</Link>
						) : (
							album.artistName
						)}
						{line ? ` · ${line}` : null}
					</p>
				</div>
				{isInLibrary ? (
					<span className="mt-0.5 shrink-0">
						<LibraryMark isFavorite={state?.isFavorite} />
					</span>
				) : null}
				{mark ? (
					<span className="shrink-0 rounded-full bg-foreground/10 px-2 py-0.5 font-medium text-foreground text-xs tabular-nums">
						{mark}
					</span>
				) : state?.isSaved ? (
					<ListenLaterMark />
				) : null}
			</div>
		</div>
	);
}
