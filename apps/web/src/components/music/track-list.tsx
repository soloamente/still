"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { ExplicitMark } from "@/components/music/explicit-mark";
import { KeptIcon } from "@/components/music/library-mark";
import {
	useFavorite,
	useSignedInAction,
} from "@/components/music/music-actions";
import { useMusicQuickLog } from "@/components/music/music-quick-log-sheet";
import {
	PreviewIcon,
	startPreview,
	usePreviewView,
} from "@/components/music/preview-button";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { musicRequest } from "@/lib/music/music-client";
import { formatTrackLength, groupByDisc } from "@/lib/music/music-format";
import type {
	AlbumCard,
	AlbumPreviews,
	AlbumTrack,
	LibrarySongMark,
	MusicLog,
	MusicProvider,
	SongDetail,
	TrackLog,
} from "@/lib/music/music-types";
import { playAlbumPreview, togglePreview } from "@/lib/music/preview-player";
import { toast } from "@/lib/toast";

const CELL_BUTTON_CLASS =
	"pointer-events-auto flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-foreground";

/** The player's own queue rows, with a place for the heart and score. */
const COLUMNS =
	"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_14rem]";

/** One song: press to play, with its heart and score. */
export function TrackRow({
	song,
	position,
	detail,
	detailHref,
	trailing,
	log,
	isCurrent = false,
	isSyncedFavorite,
	libraryOn,
	onPlay,
	onLogChange,
}: {
	song: {
		songId: string;
		title: string;
		artistName: string;
		coverUrl: string | null;
		isExplicit?: boolean;
	};
	position: number;
	/** The middle column: who it is by, or the album it is on. */
	detail: string | null;
	detailHref?: string | null;
	/** The last column: its length, or how often it was played. */
	trailing: string | null;
	log: TrackLog | null;
	isCurrent?: boolean;
	isSyncedFavorite: boolean;
	/** The connected service that has it in the library. */
	libraryOn: MusicProvider | null;
	onPlay: () => void;
	onLogChange: (songId: string, log: MusicLog | null) => void;
}) {
	const { songId, title, artistName, coverUrl } = song;
	const view = usePreviewView(songId, "song");
	const isLoaded = view === "playing" || view === "paused";
	const whenSignedIn = useSignedInAction();
	const openQuickLog = useMusicQuickLog((state) => state.open);
	const target = { songId };
	const onChange = (next: MusicLog | null) => onLogChange(songId, next);
	const favorite = useFavorite(
		target,
		log,
		onChange,
		{ title, artistName },
		isSyncedFavorite,
	);
	const score = formatStoredLogRatingDisplay(log?.rating);
	/** A song in the diary is in the library, whether or not a service has it. */
	const isInLibrary = libraryOn !== null || log !== null;

	/** The list only knows score and heart, so an existing log is read in full first. */
	async function openLog() {
		try {
			const full = log
				? (await musicRequest<SongDetail>(`songs/${songId}`)).viewer.log
				: null;
			openQuickLog({
				target,
				title,
				artistName,
				coverUrl,
				log: full,
				synced: { isFavorite: isSyncedFavorite, libraryOn },
				onChange,
			});
		} catch {
			toast.failed("Couldn't open your log", openLog);
		}
	}

	return (
		<li
			className={cn(
				COLUMNS,
				"group/track relative rounded-2xl px-2.5 py-2 transition-colors duration-150",
				isLoaded || isCurrent
					? "bg-background"
					: "[@media(hover:hover)]:hover:bg-background/60",
			)}
		>
			<button
				type="button"
				aria-label={view === "playing" ? `Pause ${title}` : `Play ${title}`}
				onClick={() => (isLoaded ? togglePreview() : onPlay())}
				className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset"
			/>
			<div className="pointer-events-none relative flex min-w-0 items-center gap-3">
				<span className="w-5 shrink-0 text-center text-muted-foreground text-sm tabular-nums">
					{position}
				</span>
				<span className="size-10 shrink-0 overflow-hidden rounded-lg">
					<CoverImage coverUrl={coverUrl} size={250} />
				</span>
				<div className="min-w-0">
					<div className="flex min-w-0 items-center gap-2">
						<Link
							href={`/music/songs/${songId}`}
							aria-current={isCurrent ? "page" : undefined}
							className="pointer-events-auto block w-fit max-w-full truncate rounded-sm font-medium text-foreground underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:underline"
						>
							{title}
						</Link>
						{song.isExplicit ? (
							<ExplicitMark className="text-muted-foreground" />
						) : null}
					</div>
					<p className="truncate text-muted-foreground text-sm sm:hidden">
						{detail}
					</p>
				</div>
			</div>
			<span className="pointer-events-none relative truncate text-muted-foreground text-sm max-sm:hidden">
				{detailHref ? (
					<Link
						href={detailHref}
						className="pointer-events-auto rounded-sm underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:underline"
					>
						{detail}
					</Link>
				) : (
					detail
				)}
			</span>
			<div className="pointer-events-none relative flex items-center justify-end">
				{view === "loading" ? (
					<PreviewIcon view="loading" />
				) : isLoaded ? (
					<PlayingBars
						isPlaying={view === "playing"}
						className="mr-1.5 text-foreground"
					/>
				) : null}
				<button
					type="button"
					aria-label={
						isInLibrary && !favorite.isLiked
							? `Favorite ${title}, in your library`
							: `Favorite ${title}`
					}
					aria-pressed={favorite.isLiked}
					disabled={favorite.isBusy}
					onClick={() => whenSignedIn(() => void favorite.toggle())}
					className={cn(
						CELL_BUTTON_CLASS,
						"w-10 transition-opacity duration-150",
						"text-muted-foreground",
						!favorite.isLiked &&
							!isInLibrary &&
							"[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/track:opacity-100",
					)}
				>
					<KeptIcon
						isFavorite={favorite.isLiked}
						isInLibrary={isInLibrary}
						size={16}
					/>
				</button>
				<button
					type="button"
					aria-label={
						score ? `Your score for ${title}: ${score}. Edit` : `Rate ${title}`
					}
					onClick={() => whenSignedIn(() => void openLog())}
					className={cn(CELL_BUTTON_CLASS, "w-16")}
				>
					<span
						className={cn(
							"rounded-full px-2.5 py-1 font-medium text-xs tabular-nums",
							score
								? "bg-foreground text-background"
								: "bg-foreground/10 text-muted-foreground",
						)}
					>
						{score ?? "Rate"}
					</span>
				</button>
				<span className="w-[5.75rem] shrink-0 whitespace-nowrap text-right text-muted-foreground text-sm tabular-nums max-sm:hidden">
					{trailing}
				</span>
			</div>
		</li>
	);
}

/** The album in order. Pressing a row plays it; the title opens the song. */
export function TrackList({
	album,
	tracks,
	previews,
	trackLogs,
	syncedFavorites,
	librarySongs,
	currentSongId,
	onLogChange,
}: {
	album: AlbumCard;
	tracks: AlbumTrack[];
	/** They say which songs are explicit. */
	previews: AlbumPreviews | null;
	trackLogs: TrackLog[];
	/** Songs favorited on a connected service. */
	syncedFavorites: string[];
	/** Songs in a connected library. */
	librarySongs: LibrarySongMark[];
	/** The song whose page this is on, when it is one. */
	currentSongId?: string;
	onLogChange: (songId: string, log: MusicLog | null) => void;
}) {
	const discs = groupByDisc(tracks);
	return (
		<div className="flex flex-col gap-8">
			{discs.map(({ disc, tracks: discTracks }) => (
				<section
					key={disc}
					aria-label={discs.length > 1 ? `Disc ${disc}` : "Tracks"}
				>
					{discs.length > 1 ? (
						<h3 className="mb-2 px-3 text-muted-foreground text-sm">
							Disc {disc}
						</h3>
					) : null}
					<ol>
						{discTracks.map((track) => (
							<TrackRow
								key={`${track.position}-${track.songId}`}
								song={{
									songId: track.songId,
									title: track.title,
									artistName: track.artistName ?? album.artistName,
									coverUrl: album.coverUrl,
									isExplicit: previews?.songs.some(
										({ songId, isExplicit }) =>
											isExplicit && songId === track.songId,
									),
								}}
								position={track.position}
								detail={track.artistName ?? album.artistName}
								trailing={formatTrackLength(track.lengthMs)}
								onPlay={() =>
									startPreview(() =>
										playAlbumPreview(album, tracks, track.songId),
									)
								}
								isCurrent={track.songId === currentSongId}
								isSyncedFavorite={syncedFavorites.includes(track.songId)}
								libraryOn={
									librarySongs.find(({ songId }) => songId === track.songId)
										?.provider ?? null
								}
								log={
									trackLogs.find((entry) => entry.songId === track.songId) ??
									null
								}
								onLogChange={onLogChange}
							/>
						))}
					</ol>
				</section>
			))}
		</div>
	);
}
