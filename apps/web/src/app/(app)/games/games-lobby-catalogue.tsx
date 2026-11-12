"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HomeLobbyChipPopover } from "@/components/home/home-lobby-chip-popover";
import { HomeLobbyFilterRow } from "@/components/home/home-lobby-filter-row";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import {
	HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
	HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { stillApiOrigin } from "@/lib/still-api-origin";

type GameSlice = "popular" | "latest" | "upcoming";
type GamePlatform = "all" | "pc" | "playstation" | "xbox" | "nintendo";

type GameGridItem = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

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

export function GamesLobbyCatalogue() {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const slice = parseSlice(searchParams.get("slice"));
	const platform = parsePlatform(searchParams.get("platform"));

	const [games, setGames] = useState<GameGridItem[]>([]);
	const [failed, setFailed] = useState(false);
	const [loading, setLoading] = useState(true);

	const replaceFilters = useCallback(
		(nextSlice: GameSlice, nextPlatform: GamePlatform) => {
			const params = new URLSearchParams(searchParams.toString());
			params.set("slice", nextSlice);
			params.set("platform", nextPlatform);
			router.replace(`${pathname}?${params.toString()}`, { scroll: false });
		},
		[pathname, router, searchParams],
	);

	const loadGames = useCallback(async () => {
		setLoading(true);
		setFailed(false);
		try {
			const url = new URL("/api/games", stillApiOrigin());
			url.searchParams.set("slice", slice);
			url.searchParams.set("platform", platform);
			const res = await fetch(url.toString(), { credentials: "include" });
			if (!res.ok) throw new Error("games catalogue failed");
			const body = (await res.json()) as { games?: GameGridItem[] };
			setGames(body.games ?? []);
		} catch {
			setGames([]);
			setFailed(true);
		} finally {
			setLoading(false);
		}
	}, [platform, slice]);

	useEffect(() => {
		void loadGames();
	}, [loadGames]);

	const platformLabel =
		PLATFORM_OPTIONS.find((entry) => entry.id === platform)?.label ?? "All";

	return (
		<section
			className={cn(
				HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
				"overflow-visible",
			)}
		>
			<div className="bg-card px-1 pb-2 sm:px-4">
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
					<p className="font-medium text-foreground">Could not load games</p>
					<p className="text-muted-foreground text-sm">
						Something went wrong on our side.
					</p>
					<Button type="button" size="pill" onClick={() => void loadGames()}>
						Try again
					</Button>
				</div>
			) : loading ? (
				<div className="px-1 py-8 text-center text-muted-foreground text-sm sm:px-4">
					Loading games…
				</div>
			) : games.length === 0 ? (
				<div className="px-1 py-16 text-center text-muted-foreground text-sm sm:px-4">
					No games in this slice yet.
				</div>
			) : (
				<div
					className={cn("px-1 sm:px-4", HOME_LOBBY_CATALOGUE_GRID_CLASSNAME)}
				>
					{games.map((entry) => (
						<Link
							key={entry.igdbId}
							href={`/games/${entry.igdbId}`}
							className="group flex min-w-0 flex-col gap-2"
						>
							<div
								className={cn(
									"relative aspect-2/3 w-full overflow-hidden",
									HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
								)}
							>
								{entry.coverUrl ? (
									<Image
										src={entry.coverUrl}
										alt=""
										fill
										className="object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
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
							<p className="line-clamp-2 text-pretty font-medium text-foreground text-sm leading-snug">
								{entry.title}
								{entry.year != null ? (
									<span className="text-muted-foreground"> ({entry.year})</span>
								) : null}
							</p>
						</Link>
					))}
				</div>
			)}

			<p className="px-4 pt-4 pb-6 text-center text-muted-foreground text-xs">
				Game data from IGDB
			</p>
		</section>
	);
}
