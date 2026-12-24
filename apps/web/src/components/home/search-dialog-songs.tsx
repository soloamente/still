"use client";

import { cn } from "@still/ui/lib/utils";

import { SearchDialogKeyboardFocusWrap } from "@/components/home/search-dialog-keyboard-focus-wrap";
import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { ExplicitMark } from "@/components/music/explicit-mark";
import {
	PreviewButton,
	usePreviewView,
} from "@/components/music/preview-button";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { formatTrackLength } from "@/lib/music/music-format";
import type { SongCard } from "@/lib/music/music-types";
import { playSongPreview } from "@/lib/music/preview-player";
import type { MusicSearchItem } from "@/lib/music/use-music-search";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

type RowProps = {
	song: SongCard;
	index: number;
	isFocused: boolean;
	onOpen: () => void;
};

/** Covers the whole row, so the play button can sit on top of it. */
function OpenButton({
	song,
	index,
	onOpen,
	className,
}: Omit<RowProps, "isFocused"> & { className: string }) {
	return (
		<button
			type="button"
			data-search-dialog-result-index={index}
			aria-label={`${song.title} by ${song.artistName}${song.isExplicit ? ", explicit" : ""}`}
			onClick={onOpen}
			className={cn(
				"absolute inset-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset",
				className,
			)}
		/>
	);
}

function Play({ song, className }: { song: SongCard; className: string }) {
	return (
		<PreviewButton
			id={song.id}
			kind="song"
			title={song.title}
			play={() => playSongPreview(song)}
			className={cn("pointer-events-auto", className)}
		/>
	);
}

/** The best match, on its cover's own colour. */
function TopSong({ song, index, isFocused, onOpen }: RowProps) {
	const color = useSearchDialogPeoplePortraitScrimColor(
		musicCoverUrl(song.coverUrl, 250),
	);
	const length = formatTrackLength(song.lengthMs);
	return (
		<SearchDialogKeyboardFocusWrap
			focused={isFocused}
			className="flex w-full min-w-0 rounded-[20px]"
		>
			<div
				className={cn(
					"relative flex w-full min-w-0 items-center gap-4 overflow-hidden rounded-[20px] p-3 transition-colors duration-300 motion-reduce:transition-none",
					color ? "text-white" : "bg-card text-foreground",
				)}
				style={
					color
						? // Light covers are darkened until white text reads well on them.
							{ backgroundColor: `oklch(from ${color} min(l, 0.42) c h)` }
						: undefined
				}
			>
				<OpenButton
					song={song}
					index={index}
					onOpen={onOpen}
					className="rounded-[20px]"
				/>
				<span className="pointer-events-none relative size-24 shrink-0 overflow-hidden rounded-xl sm:size-28">
					<CoverImage coverUrl={song.coverUrl} size={250} priority />
				</span>
				<div className="pointer-events-none relative min-w-0 flex-1">
					<p className="line-clamp-2 text-balance font-semibold text-xl leading-tight tracking-tight sm:text-2xl">
						{song.title}
					</p>
					<p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm">
						{song.isExplicit ? <ExplicitMark /> : null}
						<span className="truncate">{song.artistName}</span>
					</p>
					<p className="mt-0.5 truncate text-sm tabular-nums opacity-75">
						{[song.albumTitle, length].filter(Boolean).join(" · ")}
					</p>
				</div>
				<Play
					song={song}
					className={cn(
						"relative mr-1 size-12 shrink-0",
						color ? "bg-white text-black" : "bg-foreground text-background",
					)}
				/>
			</div>
		</SearchDialogKeyboardFocusWrap>
	);
}

function SongRow({ song, index, isFocused, onOpen }: RowProps) {
	const view = usePreviewView(song.id, "song");
	const isLoaded = view === "playing" || view === "paused";
	return (
		<SearchDialogKeyboardFocusWrap
			focused={isFocused}
			className="flex w-full min-w-0 rounded-[14px]"
		>
			<div
				className={cn(
					"group/song relative grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] p-1.5 pr-3 sm:grid-cols-[auto_minmax(0,5fr)_minmax(0,4fr)_3rem]",
					isLoaded ? "bg-card" : "[@media(hover:hover)]:hover:bg-card",
				)}
			>
				<OpenButton
					song={song}
					index={index}
					onOpen={onOpen}
					className="rounded-[14px]"
				/>
				<span className="pointer-events-none relative size-12 overflow-hidden rounded-lg">
					<CoverImage coverUrl={song.coverUrl} size={250} />
					<Play
						song={song}
						className={cn(
							"absolute inset-0 size-full rounded-lg bg-black/55 text-white transition-opacity duration-150 focus-visible:ring-inset",
							view === "idle" &&
								"[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/song:opacity-100",
						)}
					/>
				</span>
				<span className="pointer-events-none relative block min-w-0">
					<span className="block truncate font-medium text-foreground text-sm">
						{song.title}
					</span>
					<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-sm">
						{song.isExplicit ? <ExplicitMark /> : null}
						<span className="truncate">{song.artistName}</span>
					</span>
				</span>
				<span className="pointer-events-none relative truncate text-muted-foreground text-sm max-sm:hidden">
					{song.albumTitle}
				</span>
				<span className="pointer-events-none relative flex justify-end text-muted-foreground text-sm tabular-nums">
					{isLoaded ? (
						<PlayingBars
							isPlaying={view === "playing"}
							className="text-foreground"
						/>
					) : (
						formatTrackLength(song.lengthMs)
					)}
				</span>
			</div>
		</SearchDialogKeyboardFocusWrap>
	);
}

/** Songs in ⌘K: the best match large, the rest as rows that play and open. */
export function SearchDialogSongs({
	items,
	focusedIndex,
	indexBase,
	onPick,
	isLoading,
}: {
	items: readonly MusicSearchItem[];
	focusedIndex: number | null;
	indexBase: number;
	onPick: (href: string) => void;
	isLoading: boolean;
}) {
	return (
		<ul
			aria-label="Songs"
			className={cn("flex flex-col gap-0.5", isLoading && "opacity-55")}
		>
			{items.map(({ id, href, song }, local) => {
				if (!song) return null;
				const index = indexBase + local;
				const Row = local === 0 ? TopSong : SongRow;
				return (
					<li
						key={id}
						className={cn("min-w-0 list-none", local === 0 && "mb-2")}
					>
						<Row
							song={song}
							index={index}
							isFocused={focusedIndex === index}
							onOpen={() => onPick(href)}
						/>
					</li>
				);
			})}
		</ul>
	);
}

/** The same shapes while the first answer loads. */
export function SearchDialogSongsSkeleton() {
	return (
		<div className="flex flex-col gap-2" aria-hidden>
			<div className="h-30 animate-pulse rounded-[20px] bg-card motion-reduce:animate-none sm:h-34" />
			{["a", "b", "c", "d", "e", "f"].map((slot) => (
				<div
					key={slot}
					className="h-15 animate-pulse rounded-[14px] bg-card motion-reduce:animate-none"
				/>
			))}
		</div>
	);
}
