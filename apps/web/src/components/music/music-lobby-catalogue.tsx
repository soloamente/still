"use client";

import { cn } from "@still/ui/lib/utils";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { HomeLobbyFilterRow } from "@/components/home/home-lobby-filter-row";
import {
	ALBUM_GRID_CLASS,
	AlbumSkeletons,
	AlbumTiles,
} from "@/components/music/album-grid";
import { GenreIcon } from "@/components/music/genre-icon";
import { LoadFailure } from "@/components/music/load-failure";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { musicRequest } from "@/lib/music/music-client";
import { MUSIC_GENRES, parseMusicGenre } from "@/lib/music/music-genres";
import type { AlbumCard } from "@/lib/music/music-types";

const SORTS = [
	{ id: "popular", label: "Popular" },
	{ id: "new", label: "New" },
	{ id: "upcoming", label: "Upcoming" },
	{ id: "alltime", label: "All time" },
] as const;

type MusicSort = (typeof SORTS)[number]["id"];
type CataloguePage = {
	albums: AlbumCard[];
	hasMore: boolean;
	nextOffset: number;
};

const PAGE_SIZE = 24;
const FIRST_ROW = 6;

/** Loaded pages per filter, so coming back from an album shows the same wall. */
const loadedPages = new Map<string, CataloguePage[]>();

export function MusicLobbyCatalogue() {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const sort: MusicSort =
		SORTS.find(({ id }) => id === searchParams.get("sort"))?.id ?? "popular";
	const genre = parseMusicGenre(searchParams.get("genre"));
	const query = `catalogue?sort=${sort}${genre === "all" ? "" : `&genre=${genre}`}&limit=${PAGE_SIZE}`;

	const [state, setState] = useState<{ query: string; pages: CataloguePage[] }>(
		() => ({ query, pages: loadedPages.get(query) ?? [] }),
	);
	const [failedQuery, setFailedQuery] = useState<string | null>(null);
	const loadingRef = useRef<string | null>(null);
	const sentinelRef = useRef<HTMLDivElement>(null);

	const pages =
		state.query === query ? state.pages : (loadedPages.get(query) ?? []);
	const last = pages.at(-1);
	const hasFailed = failedQuery === query;

	const loadNext = useCallback(async () => {
		if (loadingRef.current === query) return;
		loadingRef.current = query;
		setFailedQuery(null);
		const previous = loadedPages.get(query) ?? [];
		try {
			const page = await musicRequest<CataloguePage>(
				`${query}&offset=${previous.at(-1)?.nextOffset ?? 0}`,
			);
			const seen = new Set(
				previous.flatMap((entry) => entry.albums.map((album) => album.id)),
			);
			const next = [
				...previous,
				{ ...page, albums: page.albums.filter((album) => !seen.has(album.id)) },
			];
			loadedPages.set(query, next);
			// The filter may have changed while this was loading.
			if (loadingRef.current === query) setState({ query, pages: next });
		} catch (error) {
			console.warn("[music] catalogue failed", error);
			setFailedQuery(query);
		} finally {
			if (loadingRef.current === query) loadingRef.current = null;
		}
	}, [query]);

	useEffect(() => {
		if (!loadedPages.has(query)) void loadNext();
	}, [query, loadNext]);

	const canLoadMore = Boolean(last?.hasMore) && !hasFailed;
	const pageCount = pages.length;
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new page moves the sentinel, so it is watched afresh
	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!sentinel || !canLoadMore) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.at(-1)?.isIntersecting) void loadNext();
			},
			{ rootMargin: "600px" },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [canLoadMore, loadNext, pageCount]);

	function changeFilter(key: "sort" | "genre", value: string) {
		const params = new URLSearchParams(searchParams.toString());
		params.set(key, value);
		router.replace(`${pathname}?${params}`, { scroll: false });
	}

	const isEmpty = last && pages.every((page) => page.albums.length === 0);

	return (
		<section
			className={cn(
				HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
				"overflow-visible",
			)}
		>
			<HomeLobbyFilterRow
				leading={
					<SegmentedPillToolbar
						layoutId="music-catalogue-sort"
						aria-label="Sort albums"
						value={sort}
						onChange={(next) => changeFilter("sort", next)}
						options={SORTS}
						className="max-w-none shrink-0 flex-nowrap justify-start"
						optionClassName="whitespace-nowrap px-4 sm:px-5"
					/>
				}
				trailing={
					<StillPopoverSelect
						id="music-genre"
						value={genre}
						onChange={(next) => changeFilter("genre", next)}
						options={MUSIC_GENRES.map(({ id, label }) => ({
							value: id,
							label,
							icon: <GenreIcon genre={id} />,
						}))}
						placeholder="All genres"
						listAriaLabel="Genre"
						wrapperClassName="min-h-0 w-auto"
						triggerClassName="h-11 w-auto min-w-50 gap-2 rounded-full bg-background px-4 font-medium text-sm"
						contentClassName="w-auto min-w-48"
						popoverAlign="end"
						popoverSide="bottom"
						surface="background"
					/>
				}
			/>
			{pages.length === 0 && hasFailed ? (
				<LoadFailure what="albums" onRetry={() => void loadNext()} />
			) : isEmpty ? (
				<p className="px-4 py-20 text-center text-muted-foreground text-sm">
					No albums here right now
				</p>
			) : (
				<CataloguePosterGroup
					className={ALBUM_GRID_CLASS}
					aria-busy={pages.length === 0 || undefined}
				>
					{pages.map((page, index) => (
						<AlbumTiles
							key={page.nextOffset}
							albums={page.albums}
							priorityCount={index === 0 ? FIRST_ROW : 0}
						/>
					))}
					{pages.length === 0 ? (
						<AlbumSkeletons />
					) : canLoadMore ? (
						<AlbumSkeletons count={6} />
					) : null}
				</CataloguePosterGroup>
			)}
			{pages.length > 0 && hasFailed ? (
				<LoadFailure what="more albums" onRetry={() => void loadNext()} />
			) : null}
			<div ref={sentinelRef} className="h-px" aria-hidden />
			<p className="px-4 pt-4 pb-6 text-center text-muted-foreground text-xs">
				Music data from MusicBrainz and ListenBrainz. Covers from the Cover Art
				Archive.
			</p>
		</section>
	);
}
