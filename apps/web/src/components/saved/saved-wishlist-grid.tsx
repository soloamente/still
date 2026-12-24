"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HomeCatalogueSearchGridSkeleton } from "@/components/home/home-catalogue-search-infinite";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import {
	HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_LINK_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

type WishlistGame = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

export function SavedWishlistGrid() {
	// `null` while loading — the catalogue skeleton holds the grid's height so the
	// empty state never flashes in first (that read as a page jump).
	const [games, setGames] = useState<WishlistGame[] | null>(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await fetch(`${stillApiOrigin()}/api/game-wishlist/me`, {
					credentials: "include",
				});
				if (!res.ok) throw new Error("wishlist fetch failed");
				const body = (await res.json()) as { games?: WishlistGame[] };
				if (!cancelled) setGames(body.games ?? []);
			} catch {
				if (!cancelled) {
					setGames([]);
					setFailed(true);
				}
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	if (failed) {
		return (
			<p
				className="flex flex-1 items-center justify-center text-center text-muted-foreground text-sm"
				role="status"
			>
				Couldn't load your wishlist. Try again shortly.
			</p>
		);
	}

	if (games == null) {
		return <HomeCatalogueSearchGridSkeleton label="Loading your wishlist…" />;
	}

	if (games.length === 0) {
		return (
			<p
				className="flex flex-1 items-center justify-center text-center text-muted-foreground text-sm"
				role="status"
			>
				No games on your wishlist yet.
			</p>
		);
	}

	return (
		<div className={HOME_LOBBY_CATALOGUE_GRID_CLASSNAME}>
			{games.map((game) => (
				<Link
					key={game.igdbId}
					href={`/games/${game.igdbId}`}
					aria-label={game.title}
					className={cn(
						HOME_LOBBY_CATALOGUE_POSTER_LINK_CLASSNAME,
						HOME_LOBBY_CATALOGUE_POSTER_FRAME_CLASSNAME,
					)}
				>
					<div className="relative aspect-2/3 w-full overflow-hidden rounded-2xl bg-background">
						{game.coverUrl ? (
							<Image
								src={tmdbCorsSrc(igdbPosterDisplayUrl(game.coverUrl))}
								crossOrigin={tmdbCrossOrigin(
									igdbPosterDisplayUrl(game.coverUrl),
								)}
								alt=""
								fill
								className="object-cover"
								sizes="(max-width: 640px) 33vw, 160px"
								unoptimized
							/>
						) : (
							<MissingArtworkPlaceholder
								label={game.title}
								className="size-full"
							/>
						)}
					</div>
				</Link>
			))}
		</div>
	);
}
