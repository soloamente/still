"use client";

import { Button, buttonVariants } from "@still/ui/components/button";
import { BulletListGlyph18 } from "@still/ui/icons/nucleo-ui/BulletListGlyph18";
import { Grid3Glyph18 } from "@still/ui/icons/nucleo-ui/Grid3Glyph18";
import { GridGlyph18 } from "@still/ui/icons/nucleo-ui/GridGlyph18";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { DiaryLobbyChrome } from "@/components/diary/diary-lobby-chrome";
import { AlbumTile } from "@/components/music/album-tile";
import { FavoriteArtists } from "@/components/music/favorite-artists";
import { LoadFailure } from "@/components/music/load-failure";
import {
	DiaryCover,
	type DiaryItem,
	DiaryItems,
	DiarySkeleton,
} from "@/components/music/music-diary-views";
import {
	playsLabel,
	rotationAlbum,
	SyncedAlbumTile,
	type SyncedMusic,
	useLibrarySongs,
	useSyncedMusic,
} from "@/components/music/synced-music";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { formatTimeAgoLabel } from "@/lib/format";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import {
	type MusicResource,
	musicRequest,
	useMusicResource,
} from "@/lib/music/music-client";
import { mergeDiarySongs, statusLabel } from "@/lib/music/music-format";
import type {
	LibraryAlbum,
	LibrarySong,
	MusicDiaryEntry,
	RecentPlay,
	Rotation,
} from "@/lib/music/music-types";
import { type DiaryView, useDiaryView } from "@/lib/music/use-diary-view";
import { toast } from "@/lib/toast";

type Kind = "albums" | "songs";
const FAVORITES = "favorites";
type DiaryPage = {
	entries: MusicDiaryEntry[];
	hasMore: boolean;
	nextOffset: number;
};

const KINDS: { id: Kind | "artists"; label: string }[] = [
	{ id: "albums", label: "Albums" },
	{ id: "songs", label: "Songs" },
	{ id: "artists", label: "Artists" },
];
const viewLabel = (Icon: typeof GridGlyph18, name: string) => (
	<>
		<Icon aria-hidden className="size-[18px]" />
		<span className="sr-only">{name}</span>
	</>
);
const VIEW_OPTIONS: { id: DiaryView; title: string; label: ReactNode }[] = [
	{ id: "covers", title: "Covers", label: viewLabel(GridGlyph18, "Covers") },
	{ id: "wall", title: "Wall", label: viewLabel(Grid3Glyph18, "Wall") },
	{ id: "list", title: "List", label: viewLabel(BulletListGlyph18, "List") },
];
const ROTATION = "rotation";
const FILTERS: Record<Kind, { id: string; label: string }[]> = {
	albums: [
		{ id: "all", label: "All" },
		{ id: ROTATION, label: "In rotation" },
		{ id: FAVORITES, label: "Favorites" },
		{ id: "shelved", label: "Dropped" },
	],
	songs: [
		{ id: "all", label: "All" },
		{ id: ROTATION, label: "In rotation" },
		{ id: FAVORITES, label: "Favorites" },
	],
};

const songKey = (song: { title: string; artistName: string }) =>
	`${song.title}|${song.artistName}`.toLowerCase();

function filterQuery(filter: string): string {
	if (filter === "all") return "";
	return filter === FAVORITES ? "&liked=1" : `&status=${filter}`;
}

function listenedLabel(iso: string): string {
	return new Date(iso).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

function albumItem(entry: MusicDiaryEntry): DiaryItem[] {
	const { album } = entry;
	if (!album) return [];
	return [
		{
			key: entry.id,
			title: album.title,
			artistName: album.artistName,
			coverUrl: album.coverUrl,
			detail: listenedLabel(entry.listenedAt),
			mark:
				formatStoredLogRatingDisplay(entry.rating) || statusLabel(entry.status),
			isFavorite: entry.liked,
			provider: null,
			href: `/music/albums/${album.id}`,
		},
	];
}

function syncedAlbumItem(album: LibraryAlbum): DiaryItem {
	return {
		key: `${album.provider}-${album.externalId}`,
		title: album.title,
		artistName: album.artistName,
		coverUrl: album.coverUrl,
		detail: playsLabel(album.playCount),
		mark: null,
		isFavorite: false,
		provider: album.provider,
		url: album.url,
		syncedAlbum: album,
	};
}

function songItem(
	entry: MusicDiaryEntry,
	favorites: ReadonlySet<string>,
): DiaryItem[] {
	const { song } = entry;
	if (!song) return [];
	return [
		{
			key: entry.id,
			title: song.title,
			artistName: song.artistName,
			coverUrl: entry.album?.coverUrl ?? null,
			detail: listenedLabel(entry.listenedAt),
			mark: formatStoredLogRatingDisplay(entry.rating) || null,
			isFavorite: entry.liked || favorites.has(songKey(song)),
			provider: null,
			href: `/music/songs/${song.id}`,
		},
	];
}

function syncedSongItem(
	song: RecentPlay | LibrarySong,
	isFavorite: boolean,
): DiaryItem {
	const playedAt = "playedAt" in song ? song.playedAt : null;
	return {
		key:
			"externalId" in song
				? `${song.provider}-${song.externalId}`
				: `play-${song.provider}-${songKey(song)}`,
		title: song.title,
		artistName: song.artistName,
		coverUrl: song.coverUrl,
		detail: playedAt ? formatTimeAgoLabel(playedAt) : null,
		mark: null,
		isFavorite,
		provider: song.provider,
		url: song.url,
	};
}

/** A synced library can have thousands of albums; they are drawn in steps. */
const SHOWN_STEP = 120;

function RevealMore({ onReach }: { onReach: () => void }) {
	const ref = useRef<HTMLDivElement>(null);
	const latest = useRef(onReach);
	useEffect(() => {
		latest.current = onReach;
	}, [onReach]);
	useEffect(() => {
		if (!ref.current) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.at(-1)?.isIntersecting) latest.current();
			},
			{ rootMargin: "1200px" },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, []);
	return <div ref={ref} aria-hidden />;
}

function EmptyDiary({ kind, isFiltered }: { kind: Kind; isFiltered: boolean }) {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center">
			<p className="font-medium text-foreground">
				{isFiltered ? `No ${kind} here` : `No ${kind} in your diary yet`}
			</p>
			{isFiltered ? null : (
				<div className="flex flex-wrap justify-center gap-2">
					<Link
						href="/music"
						className={buttonVariants({ size: "pill", variant: "secondary" })}
					>
						Browse music
					</Link>
					<Link
						href="/me/settings/connections"
						className={buttonVariants({ size: "pill" })}
					>
						Connect a service
					</Link>
				</div>
			)}
		</div>
	);
}

const rotationDetail = (playCount: number) =>
	`${playsLabel(playCount)} this month`;

/** What the person plays often lately. */
function RotationEntries({ kind, view }: { kind: Kind; view: DiaryView }) {
	const { data, status, reload } = useMusicResource<Rotation>("me/rotation");
	if (status === "error" && !data) {
		return <LoadFailure what="your rotation" onRetry={reload} />;
	}
	if (!data) return <DiarySkeleton view={view} />;
	const items: DiaryItem[] =
		kind === "albums"
			? data.albums.map((album) => ({
					...syncedAlbumItem(rotationAlbum(album)),
					key: songKey(album),
					detail: rotationDetail(album.playCount),
					isJustPlayed: true,
				}))
			: data.songs.map((song) => ({
					key: songKey(song),
					title: song.title,
					artistName: song.artistName,
					albumTitle: song.albumTitle,
					coverUrl: song.coverUrl,
					detail: rotationDetail(song.playCount),
					mark: null,
					isFavorite: false,
					provider: song.provider,
					isJustPlayed: true,
				}));
	if (items.length === 0) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-center">
				<p className="font-medium text-foreground">Nothing in rotation yet</p>
				<p className="max-w-sm text-pretty text-muted-foreground text-sm">
					{kind === "albums"
						? "Albums show here after 5 song plays in a week, or 10 in a month."
						: "Songs show here after 3 plays in a week, or 6 in a month."}
				</p>
			</div>
		);
	}
	return (
		<div className="flex flex-col items-center gap-8 pb-8">
			<DiaryItems
				items={items}
				view={view}
				renderCover={(item) =>
					item.syncedAlbum ? (
						<SyncedAlbumTile
							key={item.key}
							album={item.syncedAlbum}
							isInLibrary={false}
						/>
					) : (
						<DiaryCover key={item.key} item={item} />
					)
				}
			/>
		</div>
	);
}

function DiaryEntries({
	path,
	kind,
	filter,
	synced,
	view,
}: {
	path: string;
	kind: Kind;
	filter: string;
	synced: MusicResource<SyncedMusic>;
	view: DiaryView;
}) {
	const { data, status, reload } = useMusicResource<DiaryPage>(path);
	const [more, setMore] = useState<DiaryPage | null>(null);
	const [isLoadingMore, setIsLoadingMore] = useState(false);
	const wantsSynced = filter === "all";
	const wantsLibrary =
		kind === "songs" && (wantsSynced || filter === FAVORITES);
	// Library songs have no date, so they come after everything dated.
	const areLogsDone = data ? !(more ?? data).hasMore : false;
	const [shownCount, setShownCount] = useState(SHOWN_STEP);
	const library = useLibrarySongs(
		wantsLibrary && areLogsDone
			? `me/library/songs${filter === FAVORITES ? "?favorites=1" : ""}`
			: null,
	);

	if (status === "error" && !data) {
		return <LoadFailure what="your diary" onRetry={reload} />;
	}
	// Both arrive before anything shows, so synced music never pushes in late.
	if (
		!data ||
		library.isLoading ||
		(wantsSynced && synced.status === "loading" && !synced.data)
	) {
		return <DiarySkeleton view={view} />;
	}
	const last = more ?? data;
	const entries = [...data.entries, ...(more?.entries ?? [])];
	// After the last logged album, so loading more never moves what is on screen.
	const albums =
		last.hasMore || !wantsSynced
			? []
			: (synced.data?.albums ?? []).filter(({ isRepeat }) => !isRepeat);
	const songs = mergeDiarySongs(
		entries,
		wantsSynced ? (synced.data?.recent ?? []) : [],
		last.hasMore,
	);
	const syncedFailure =
		wantsSynced && synced.status === "error" && !synced.data ? (
			<LoadFailure what="your synced music" onRetry={synced.reload} />
		) : wantsLibrary && library.hasFailed ? (
			<LoadFailure what="your library songs" onRetry={library.retry} />
		) : null;
	// One library: a song shows once, however many services have it.
	const shown = new Set(
		songs.flatMap((song) => {
			if (song.kind === "play") return [songKey(song.play)];
			return song.entry.song ? [songKey(song.entry.song)] : [];
		}),
	);
	const favorites = new Set(
		library.songs.filter(({ isFavorite }) => isFavorite).map(songKey),
	);
	const librarySongs = library.songs.filter((song) => {
		const key = songKey(song);
		if (shown.has(key)) return false;
		shown.add(key);
		return true;
	});
	const items: DiaryItem[] =
		kind === "albums"
			? [...entries.flatMap(albumItem), ...albums.map(syncedAlbumItem)]
			: [
					...songs.flatMap((song) =>
						song.kind === "log"
							? songItem(song.entry, favorites)
							: [syncedSongItem(song.play, favorites.has(songKey(song.play)))],
					),
					...librarySongs.map((song) => syncedSongItem(song, song.isFavorite)),
				];

	const visible = items.slice(0, shownCount);

	const renderCover = (item: DiaryItem) => {
		if (kind === "songs") return <DiaryCover key={item.key} item={item} />;
		if (item.syncedAlbum) {
			return <SyncedAlbumTile key={item.key} album={item.syncedAlbum} />;
		}
		const entry = entries.find(({ id }) => id === item.key);
		return entry?.album ? (
			<AlbumTile
				key={item.key}
				album={entry.album}
				state={{
					rating: entry.rating,
					status: entry.status,
					isFavorite: entry.liked,
				}}
				detail={item.detail}
			/>
		) : null;
	};

	async function loadMore() {
		setIsLoadingMore(true);
		try {
			const page = await musicRequest<DiaryPage>(
				`${path}&offset=${last.nextOffset}`,
			);
			setMore({
				...page,
				entries: [...(more?.entries ?? []), ...page.entries],
			});
		} catch {
			toast.failed("Couldn't load more of your diary", loadMore);
		} finally {
			setIsLoadingMore(false);
		}
	}

	if (items.length === 0) {
		return (
			syncedFailure ?? <EmptyDiary kind={kind} isFiltered={filter !== "all"} />
		);
	}
	return (
		<div className="flex flex-col items-center gap-8 pb-8">
			<DiaryItems items={visible} view={view} renderCover={renderCover} />
			{last.hasMore ? (
				<Button
					type="button"
					size="pill"
					className="min-w-32"
					disabled={isLoadingMore}
					onClick={() => void loadMore()}
				>
					Load more
				</Button>
			) : null}
			{syncedFailure}
			{visible.length < items.length ? (
				<RevealMore
					key={visible.length}
					onReach={() => setShownCount(visible.length + SHOWN_STEP)}
				/>
			) : null}
			<div ref={library.sentinelRef} aria-hidden />
		</div>
	);
}

/** Diary → Music: everything logged, plus what connected services synced. */
export function MusicDiary() {
	const [tab, setTab] = useState<Kind | "artists">("albums");
	const kind = tab === "artists" ? "albums" : tab;
	const [filter, setFilter] = useState("all");
	const [view, setView] = useDiaryView();
	const synced = useSyncedMusic();
	return (
		<>
			<DiaryLobbyChrome
				leading={
					<SegmentedPillToolbar
						layoutId="music-diary-kind"
						aria-label="Albums, songs or artists"
						value={tab}
						onChange={(next) => {
							setTab(next);
							setFilter("all");
						}}
						options={KINDS}
						compact
					/>
				}
				trailing={
					tab === "artists" ? null : (
						<SegmentedPillToolbar
							layoutId="music-diary-view"
							aria-label="View"
							value={view}
							onChange={setView}
							options={VIEW_OPTIONS}
							className="flex-nowrap"
							optionClassName="px-3 sm:px-3"
							compact
						/>
					)
				}
			/>
			{tab === "artists" ? (
				<FavoriteArtists />
			) : (
				<>
					<div
						className="scrollbar-none -mx-1 overflow-x-auto px-1"
						data-lenis-prevent-horizontal
					>
						<SegmentedPillToolbar
							layoutId="music-diary-filter"
							aria-label="Filter your music"
							value={filter}
							onChange={setFilter}
							options={FILTERS[kind]}
							className="mx-auto w-max max-w-none flex-nowrap"
							optionClassName="whitespace-nowrap"
							compact
						/>
					</div>
					{filter === ROTATION ? (
						<RotationEntries kind={kind} view={view} />
					) : (
						<DiaryEntries
							key={`${kind}-${filter}`}
							path={`me/diary?kind=${kind}${filterQuery(filter)}`}
							kind={kind}
							filter={filter}
							synced={synced}
							view={view}
						/>
					)}
				</>
			)}
		</>
	);
}
