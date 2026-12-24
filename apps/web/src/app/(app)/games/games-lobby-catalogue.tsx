"use client";

import { Button } from "@still/ui/components/button";
import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import {
	ListingHeroTileTransition,
	useListingHeroTileAnchor,
} from "@/components/detail/listing-hero-view-transition";
import { HomeLobbyChipPopover } from "@/components/home/home-lobby-chip-popover";
import { HomeLobbyFilterRow } from "@/components/home/home-lobby-filter-row";
import { DevelopingImage } from "@/components/media/developing-image";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import { NsfwArt } from "@/components/media/nsfw-art";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import {
	HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME,
	HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import {
	LISTING_HERO_TRANSITION_TYPES,
	setPendingListingHero,
} from "@/lib/listing-hero-transition";
import { fetchGamesCatalogue } from "@/lib/still-api-fetch";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

type GameSlice = "popular" | "latest" | "upcoming";
type GamePlatform = "all" | "pc" | "playstation" | "xbox" | "nintendo";

type GameGridItem = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	nsfw?: boolean;
};

/** Pages already loaded per slice + platform, kept for the browser session. */
type GamesCatalogueSnapshot = {
	games: GameGridItem[];
	hasMore: boolean;
	nextOffset: number;
};

/**
 * Coming back from a game's page renders the posters already loaded, in the
 * first frame — the detail card can only morph back into a poster that exists
 * when the route commits (and the grid does not flash its skeleton again).
 */
const catalogueSnapshots = new Map<string, GamesCatalogueSnapshot>();

function catalogueSnapshotKey(slice: GameSlice, platform: GamePlatform) {
	return `${slice}:${platform}`;
}

const SLICE_OPTIONS = [
	{ id: "popular" as const, label: "Popular" },
	{ id: "latest" as const, label: "Latest" },
	{ id: "upcoming" as const, label: "Upcoming" },
];

const PLATFORM_OPTIONS = [
	{ id: "all" as const, label: "All" },
	{ id: "pc" as const, label: "PC" },
	{ id: "playstation" as const, label: "PlayStation" },
	{ id: "xbox" as const, label: "Xbox" },
	{ id: "nintendo" as const, label: "Nintendo" },
];

function parseSlice(raw: string | null): GameSlice {
	if (raw === "latest" || raw === "upcoming") return raw;
	return "popular";
}

function parsePlatform(raw: string | null): GamePlatform {
	if (
		raw === "pc" ||
		raw === "playstation" ||
		raw === "xbox" ||
		raw === "nintendo"
	) {
		return raw;
	}
	return "all";
}

const PAGE_SIZE = 24;

/** Stable keys for poster placeholders. Not catalogue rows. */
const GAMES_POSTER_SKELETON_KEYS = [
	"a",
	"b",
	"c",
	"d",
	"e",
	"f",
	"g",
	"h",
	"i",
	"j",
	"k",
	"l",
] as const;

function GamesPosterSkeletons({ count }: { count: number }) {
	return GAMES_POSTER_SKELETON_KEYS.slice(0, count).map((key) => (
		<ShimmerBone
			key={key}
			aria-hidden
			className={cn(
				"aspect-2/3 w-full",
				HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
			)}
		/>
	));
}

/** One grid poster — the tile the game's detail card morphs from and back into. */
function GamePosterLink({ entry }: { entry: GameGridItem }) {
	const tileId = useId();
	const anchorRef = useRef<HTMLAnchorElement>(null);
	useListingHeroTileAnchor("game", entry.igdbId, tileId, anchorRef);
	const href = `/games/${entry.igdbId}`;
	const posterUrl = entry.coverUrl
		? igdbPosterDisplayUrl(entry.coverUrl)
		: null;
	return (
		// The lift is on the shell, so the eye button rises with the cover.
		<div className={cataloguePosterHoverShellClassName()}>
			<NsfwArt
				isNsfw={entry.nsfw === true && posterUrl != null}
				showTitle
				title={entry.title}
			>
				<Link
					ref={anchorRef}
					href={href}
					transitionTypes={LISTING_HERO_TRANSITION_TYPES}
					onClick={(event) => {
						if (event.button !== 0 || event.metaKey || event.ctrlKey) return;
						if (event.shiftKey || event.altKey) return;
						setPendingListingHero({
							kind: "game",
							id: entry.igdbId,
							href,
							posterUrl,
							tileId,
						});
					}}
					aria-label={
						entry.year != null ? `${entry.title} (${entry.year})` : entry.title
					}
					className="block w-full min-w-0"
				>
					<ListingHeroTileTransition
						kind="game"
						id={entry.igdbId}
						tileId={tileId}
					>
						<div
							className={cn(
								"relative aspect-2/3 w-full overflow-hidden",
								HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
							)}
						>
							{posterUrl ? (
								<DevelopingImage
									src={tmdbCorsSrc(posterUrl)}
									crossOrigin={tmdbCrossOrigin(posterUrl)}
									alt=""
									className="object-cover"
									sizes="(max-width: 640px) 50vw, 20vw"
									unoptimized
								/>
							) : (
								<MissingArtworkPlaceholder
									label={entry.title}
									className="size-full"
								/>
							)}
						</div>
					</ListingHeroTileTransition>
				</Link>
			</NsfwArt>
		</div>
	);
}

export function GamesLobbyCatalogue({
	monochromePeersOnHover = false,
}: {
	/** Settings → Appearance: other posters go monochrome while one is hovered. */
	monochromePeersOnHover?: boolean;
}) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const slice = parseSlice(searchParams.get("slice"));
	const platform = parsePlatform(searchParams.get("platform"));

	const snapshotKey = catalogueSnapshotKey(slice, platform);
	const [initialSnapshot] = useState(() => catalogueSnapshots.get(snapshotKey));
	const [games, setGames] = useState<GameGridItem[]>(
		initialSnapshot?.games ?? [],
	);
	const [failed, setFailed] = useState(false);
	const [loading, setLoading] = useState(!initialSnapshot);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(initialSnapshot?.hasMore ?? false);
	const nextOffsetRef = useRef(initialSnapshot?.nextOffset ?? 0);
	const loadingRef = useRef(false);
	const requestGenRef = useRef(0);
	const sentinelRef = useRef<HTMLDivElement>(null);

	const replaceFilters = useCallback(
		(nextSlice: GameSlice, nextPlatform: GamePlatform) => {
			const params = new URLSearchParams(searchParams.toString());
			params.set("slice", nextSlice);
			params.set("platform", nextPlatform);
			router.replace(`${pathname}?${params.toString()}`, { scroll: false });
		},
		[pathname, router, searchParams],
	);

	const loadPage = useCallback(
		async (offset: number, replace: boolean) => {
			if (loadingRef.current) return;
			loadingRef.current = true;
			const generation = requestGenRef.current;
			if (replace) setLoading(true);
			else setLoadingMore(true);
			setFailed(false);
			try {
				const res = await fetchGamesCatalogue({
					slice,
					platform,
					limit: PAGE_SIZE,
					offset,
				});
				if (generation !== requestGenRef.current) return;
				if (!res.data) throw new Error("games catalogue failed");
				const incoming = res.data.games ?? [];
				setGames((prev) => {
					if (replace) return incoming;
					const seen = new Set(prev.map((row) => row.igdbId));
					return [...prev, ...incoming.filter((row) => !seen.has(row.igdbId))];
				});
				setHasMore(res.data.hasMore === true);
				nextOffsetRef.current =
					typeof res.data.nextOffset === "number"
						? res.data.nextOffset
						: offset + incoming.length;
			} catch {
				if (generation !== requestGenRef.current) return;
				if (replace) {
					setGames([]);
					setFailed(true);
				}
				setHasMore(false);
			} finally {
				if (generation === requestGenRef.current) {
					loadingRef.current = false;
					setLoading(false);
					setLoadingMore(false);
				}
			}
		},
		[platform, slice],
	);

	useEffect(() => {
		requestGenRef.current += 1;
		loadingRef.current = false;
		const snapshot = catalogueSnapshots.get(snapshotKey);
		if (snapshot) {
			setGames(snapshot.games);
			setHasMore(snapshot.hasMore);
			setFailed(false);
			setLoading(false);
			nextOffsetRef.current = snapshot.nextOffset;
			return;
		}
		nextOffsetRef.current = 0;
		void loadPage(0, true);
	}, [loadPage, snapshotKey]);

	// Keep the loaded pages for the next visit (see `catalogueSnapshots`).
	useEffect(() => {
		if (loading || failed || games.length === 0) return;
		catalogueSnapshots.set(snapshotKey, {
			games,
			hasMore,
			nextOffset: nextOffsetRef.current,
		});
	}, [failed, games, hasMore, loading, snapshotKey]);

	useEffect(() => {
		const el = sentinelRef.current;
		if (!el || !hasMore || loading) return;
		const observer = new IntersectionObserver(
			(entries) => {
				// Newest last: a busy page gets "left" and "came back" in one delivery.
				if (!entries.at(-1)?.isIntersecting || loadingRef.current) return;
				void loadPage(nextOffsetRef.current, false);
			},
			{ root: null, rootMargin: "600px", threshold: 0 },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, [games.length, hasMore, loadPage, loading]);

	const platformLabel =
		PLATFORM_OPTIONS.find((entry) => entry.id === platform)?.label ?? "All";

	return (
		<section
			className={cn(
				HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
				"overflow-visible",
			)}
		>
			<div className="bg-card">
				<HomeLobbyFilterRow
					leading={
						<SegmentedPillToolbar
							layoutId="games-catalogue-slice"
							aria-label="Games catalogue sort"
							value={slice}
							onChange={(next) => replaceFilters(next, platform)}
							options={SLICE_OPTIONS}
						/>
					}
					trailing={
						<>
							<div className="hidden sm:block">
								<SegmentedPillToolbar
									layoutId="games-catalogue-platform"
									aria-label="Games platform filter"
									value={platform}
									onChange={(next) => replaceFilters(slice, next)}
									options={PLATFORM_OPTIONS}
								/>
							</div>
							<div className="sm:hidden">
								<HomeLobbyChipPopover
									aria-label="Games platform filter"
									title="Filter by platform"
									layoutId="games-catalogue-platform-popover"
									value={platform}
									options={PLATFORM_OPTIONS}
									triggerLabel={platformLabel}
									onChange={(next) => replaceFilters(slice, next)}
								/>
							</div>
						</>
					}
				/>
			</div>

			{failed ? (
				<div
					className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center"
					role="alert"
				>
					<p className="font-medium text-foreground">Couldn't load games</p>
					<p className="text-muted-foreground text-sm">
						Try again in a moment.
					</p>
					<Button
						type="button"
						size="pill"
						onClick={() => {
							loadingRef.current = false;
							void loadPage(0, true);
						}}
					>
						Try again
					</Button>
				</div>
			) : loading ? (
				<div aria-busy="true" aria-live="polite">
					<p className="sr-only">Loading games</p>
					<div className={HOME_LOBBY_CATALOGUE_GRID_CLASSNAME}>
						<GamesPosterSkeletons count={12} />
					</div>
				</div>
			) : games.length === 0 ? (
				<div className="px-1 py-16 text-center text-muted-foreground text-sm sm:px-4">
					No games in this slice yet.
				</div>
			) : (
				<CataloguePosterGroup
					className={cn(
						HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
						// Other posters go monochrome while one is hovered — same pref as /home.
						monochromePeersOnHover &&
							HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME,
					)}
					aria-busy={loadingMore || undefined}
				>
					{games.map((entry) => (
						<GamePosterLink key={entry.igdbId} entry={entry} />
					))}
					{loadingMore ? <GamesPosterSkeletons count={6} /> : null}
				</CataloguePosterGroup>
			)}

			{loadingMore ? <p className="sr-only">Loading more games</p> : null}
			{hasMore ? <div ref={sentinelRef} className="h-px" aria-hidden /> : null}

			<p className="px-4 pt-4 pb-6 text-center text-muted-foreground text-xs">
				Game data from IGDB
			</p>
		</section>
	);
}
