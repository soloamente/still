"use client";

import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";

import {
	ALBUM_GRID_CLASS,
	AlbumSkeletons,
} from "@/components/music/album-grid";
import { CoverImage } from "@/components/music/album-sleeve";
import { LibraryMark } from "@/components/music/library-mark";
import { ProviderMark } from "@/components/music/music-marks";
import { SyncedMark } from "@/components/music/synced-mark";
import { useOpenSyncedAlbum } from "@/components/music/synced-music";
import { HoverHint } from "@/components/ui/hover-hint";
import type { LibraryAlbum, MusicProvider } from "@/lib/music/music-types";
import type { DiaryView } from "@/lib/music/use-diary-view";
import { useOpenSong } from "@/lib/music/use-open-song";

/** One album or song in the diary, logged or synced, however it is laid out. */
export type DiaryItem = {
	key: string;
	title: string;
	artistName: string;
	albumTitle?: string | null;
	coverUrl: string | null;
	/** After the artist: a date or a play count. */
	detail: string | null;
	/** A score, or where an album stands. */
	mark: string | null;
	isFavorite: boolean;
	/** The service it came from; null for a log. */
	provider: MusicProvider | null;
	/** A page in Sense. */
	href?: string;
	/** The song or album on its service. */
	url?: string | null;
	/** Only played: it isn't in the library. */
	isJustPlayed?: boolean;
	/** Matched to a page in Sense when it is opened. */
	syncedAlbum?: LibraryAlbum;
};

const WALL_CLASS =
	"grid w-full grid-cols-4 gap-1.5 px-4 pt-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12";
const LIST_CLASS = "grid w-full grid-cols-1 gap-x-4 px-2 pt-3 md:grid-cols-2";
const FOCUS_CLASS =
	"outline-none focus-visible:ring-2 focus-visible:ring-foreground";
const SKELETON_KEYS = Array.from({ length: 48 }, (_, i) => `diary-${i}`);

type OpenerProps = {
	item: DiaryItem;
	className?: string;
	children: ReactNode;
};

function SyncedAlbumOpener({
	album,
	className,
	children,
	label,
}: Omit<OpenerProps, "item"> & { album: LibraryAlbum; label: string }) {
	const { open, isOpening } = useOpenSyncedAlbum(album);
	return (
		<button
			type="button"
			aria-label={label}
			aria-busy={isOpening || undefined}
			onClick={() => void open()}
			className={cn(
				"cursor-pointer text-left",
				FOCUS_CLASS,
				className,
				isOpening && "opacity-60",
			)}
		>
			{children}
		</button>
	);
}

function SyncedSongOpener({ item, className, children }: OpenerProps) {
	const { open, isOpening } = useOpenSong(item);
	return (
		<button
			type="button"
			aria-label={`${item.title} by ${item.artistName}`}
			aria-busy={isOpening || undefined}
			onClick={() => void open()}
			className={cn(
				"cursor-pointer text-left",
				FOCUS_CLASS,
				className,
				isOpening && "opacity-60",
			)}
		>
			{children}
		</button>
	);
}

/** Leads to the page in Sense. */
function Opener({ item, className, children }: OpenerProps) {
	const name = `${item.title} by ${item.artistName}`;
	if (item.syncedAlbum) {
		return (
			<SyncedAlbumOpener
				album={item.syncedAlbum}
				label={name}
				className={className}
			>
				{children}
			</SyncedAlbumOpener>
		);
	}
	if (item.href) {
		return (
			<Link
				href={item.href}
				aria-label={name}
				className={cn(FOCUS_CLASS, className)}
			>
				{children}
			</Link>
		);
	}
	if (item.provider) {
		return (
			<SyncedSongOpener item={item} className={className}>
				{children}
			</SyncedSongOpener>
		);
	}
	return <div className={className}>{children}</div>;
}

/** The score, then the heart or the library icon. */
function Marks({ item }: { item: DiaryItem }) {
	const { provider } = item;
	return (
		<>
			{item.mark ? (
				<span className="shrink-0 rounded-full bg-foreground/10 px-2 py-0.5 font-medium text-foreground text-xs tabular-nums">
					{item.mark}
				</span>
			) : null}
			{provider && !item.isJustPlayed ? (
				<SyncedMark
					provider={provider}
					title={item.title}
					url={item.url}
					isFavorite={item.isFavorite}
				/>
			) : item.isFavorite ? (
				<LibraryMark isFavorite />
			) : null}
		</>
	);
}

/** Spotify asks for its covers whole, with barely rounded corners. */
const coverCorners = (item: DiaryItem, own: string) =>
	item.provider === "spotify" ? "rounded-[4px]" : own;

export function DiaryCover({ item }: { item: DiaryItem }) {
	return (
		<div className="min-w-0">
			<Opener
				item={item}
				className={cn(
					"block aspect-square w-full overflow-hidden transition-[scale] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none",
					coverCorners(item, "rounded-xl"),
				)}
			>
				<CoverImage coverUrl={item.coverUrl} />
			</Opener>
			<div className="mt-2.5 flex items-start gap-2 px-0.5">
				<div className="min-w-0 flex-1">
					<p className="truncate font-medium text-foreground text-sm">
						{item.title}
					</p>
					<p className="truncate text-muted-foreground text-sm">
						{[item.artistName, item.detail].filter(Boolean).join(" · ")}
					</p>
				</div>
				<Marks item={item} />
			</div>
		</div>
	);
}

function DiaryRow({ item }: { item: DiaryItem }) {
	return (
		<li className="flex items-center gap-3 rounded-2xl pr-3 transition-colors duration-150 [@media(hover:hover)]:hover:bg-background/60">
			<Opener
				item={item}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2"
			>
				<span
					className={cn(
						"size-14 shrink-0 overflow-hidden",
						coverCorners(item, "rounded-lg"),
					)}
				>
					<CoverImage coverUrl={item.coverUrl} size={250} />
				</span>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-medium text-foreground">
						{item.title}
					</span>
					<span className="block truncate text-muted-foreground text-sm">
						{[item.artistName, item.detail].filter(Boolean).join(" · ")}
					</span>
				</span>
			</Opener>
			<Marks item={item} />
		</li>
	);
}

/** Covers only, close together. Names come up on hover. */
function DiaryWall({ items }: { items: DiaryItem[] }) {
	const hasSpotify = items.some(({ provider }) => provider === "spotify");
	return (
		<div className="w-full">
			<ul className={WALL_CLASS}>
				{items.map((item) => (
					<li key={item.key}>
						<HoverHint label={`${item.title} · ${item.artistName}`}>
							<span className="block">
								<Opener
									item={item}
									className={cn(
										"block aspect-square w-full overflow-hidden",
										coverCorners(item, "rounded-lg"),
									)}
								>
									<CoverImage coverUrl={item.coverUrl} size={250} />
								</Opener>
							</span>
						</HoverHint>
					</li>
				))}
			</ul>
			{hasSpotify ? (
				<p className="flex items-center justify-center gap-1.5 pt-6 text-muted-foreground text-sm">
					<ProviderMark provider="spotify" />
					Includes music from Spotify
				</p>
			) : null}
		</div>
	);
}

export function DiaryItems({
	items,
	view,
	renderCover,
}: {
	items: DiaryItem[];
	view: DiaryView;
	/** Albums bring their own tiles, with a record and a preview button. */
	renderCover: (item: DiaryItem) => ReactNode;
}) {
	if (view === "wall") return <DiaryWall items={items} />;
	if (view === "list") {
		return (
			<ul className={LIST_CLASS}>
				{items.map((item) => (
					<DiaryRow key={item.key} item={item} />
				))}
			</ul>
		);
	}
	return (
		<div className={cn(ALBUM_GRID_CLASS, "w-full")}>
			{items.map(renderCover)}
		</div>
	);
}

export function DiarySkeleton({ view }: { view: DiaryView }) {
	if (view === "wall") {
		return (
			<div className={WALL_CLASS} aria-busy="true">
				{SKELETON_KEYS.map((key) => (
					<ShimmerBone key={key} className="aspect-square rounded-lg" />
				))}
			</div>
		);
	}
	if (view === "list") {
		return (
			<div className={LIST_CLASS} aria-busy="true">
				{SKELETON_KEYS.slice(0, 16).map((key) => (
					<div key={key} className="flex items-center gap-3 p-2">
						<ShimmerBone className="size-14 shrink-0 rounded-lg" />
						<div className="flex-1">
							<ShimmerBone className="h-3.5 w-1/2 rounded-full" />
							<ShimmerBone className="mt-2 h-3.5 w-1/3 rounded-full" />
						</div>
					</div>
				))}
			</div>
		);
	}
	return (
		<div className={ALBUM_GRID_CLASS} aria-busy="true">
			<AlbumSkeletons />
		</div>
	);
}
