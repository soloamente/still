"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { SearchDialogKeyboardFocusWrap } from "@/components/home/search-dialog-keyboard-focus-wrap";
import { SEARCH_DIALOG_POSTER_GRID_CLASS } from "@/components/home/search-dialog-poster-grid";
import {
	SearchDialogSongs,
	SearchDialogSongsSkeleton,
} from "@/components/home/search-dialog-songs";
import { CoverImage } from "@/components/music/album-sleeve";
import { LoadFailure } from "@/components/music/load-failure";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type {
	MusicSearchItem,
	MusicSearchView,
	useMusicSearch,
} from "@/lib/music/use-music-search";

const VIEWS: { id: MusicSearchView; label: string }[] = [
	{ id: "albums", label: "Albums" },
	{ id: "songs", label: "Songs" },
];
const SKELETONS = Array.from({ length: 10 }, (_, index) => index);

function ResultText({ item }: { item: MusicSearchItem }) {
	return (
		<>
			<span className="block truncate font-medium text-foreground text-sm">
				{item.title}
			</span>
			{item.line ? (
				<span className="block truncate text-muted-foreground text-xs">
					{item.line}
				</span>
			) : null}
		</>
	);
}

/** Albums as covers, songs as rows. */
export function SearchDialogMusic({
	search,
	focusedIndex,
	indexBase,
	onPick,
	statusMessage,
	emptyState,
}: {
	search: ReturnType<typeof useMusicSearch>;
	focusedIndex: number | null;
	indexBase: number;
	onPick: (href: string) => void;
	statusMessage: string;
	emptyState: ReactNode;
}) {
	const { view, items, isLoading, hasFailed, isBrowsing, isFiltered } = search;
	const shared = { items, focusedIndex, indexBase, onPick, isLoading };

	return (
		<div className="flex flex-col gap-2.5" aria-busy={isLoading}>
			{isBrowsing || isFiltered ? null : (
				<SegmentedPillToolbar
					layoutId="search-music-view"
					aria-label="What to search in music"
					value={view}
					onChange={search.setView}
					options={VIEWS}
					compact
				/>
			)}
			<div aria-live="polite">
				{statusMessage ? (
					<span className="sr-only">{statusMessage}</span>
				) : null}
				{emptyState}
			</div>
			{hasFailed ? (
				<LoadFailure what="music" onRetry={search.reload} />
			) : items.length > 0 ? (
				view === "songs" ? (
					<SearchDialogSongs {...shared} />
				) : (
					<Albums
						{...shared}
						label={isBrowsing ? "Popular albums" : "Albums"}
					/>
				)
			) : isLoading ? (
				view === "songs" ? (
					<SearchDialogSongsSkeleton />
				) : (
					<div className={SEARCH_DIALOG_POSTER_GRID_CLASS} aria-hidden>
						{SKELETONS.map((slot) => (
							<div
								key={slot}
								className="aspect-square animate-pulse rounded-[10px] bg-card motion-reduce:animate-none"
							/>
						))}
					</div>
				)
			) : null}
		</div>
	);
}

function Albums({
	items,
	label,
	focusedIndex,
	indexBase,
	onPick,
	isLoading,
}: {
	items: readonly MusicSearchItem[];
	label: string;
	focusedIndex: number | null;
	indexBase: number;
	onPick: (href: string) => void;
	isLoading: boolean;
}) {
	return (
		<ul
			aria-label={label}
			className={cn(SEARCH_DIALOG_POSTER_GRID_CLASS, isLoading && "opacity-55")}
		>
			{items.map((item, local) => {
				const index = indexBase + local;
				return (
					<li key={item.id} className="min-w-0 list-none">
						<SearchDialogKeyboardFocusWrap
							focused={focusedIndex === index}
							className="flex w-full min-w-0 rounded-[10px]"
						>
							<button
								type="button"
								data-search-dialog-result-index={index}
								onClick={() => onPick(item.href)}
								className="w-full min-w-0 cursor-pointer rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-foreground"
							>
								<span className="block aspect-square w-full overflow-hidden rounded-[10px]">
									<CoverImage coverUrl={item.coverUrl} size={250} />
								</span>
								<span className="block min-w-0 px-0.5 pt-1.5 pb-1">
									<ResultText item={item} />
								</span>
							</button>
						</SearchDialogKeyboardFocusWrap>
					</li>
				);
			})}
		</ul>
	);
}
