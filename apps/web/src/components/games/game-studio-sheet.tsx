"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Loader2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

type StudioGame = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
};

type StudioPage = { games: StudioGame[]; hasMore: boolean; nextOffset: number };

const PAGE_SIZE = 24;

async function fetchStudioPage(
	companyId: number,
	offset: number,
	signal?: AbortSignal,
): Promise<StudioPage> {
	const res = await fetch(
		`${stillApiOrigin()}/api/games/companies/${companyId}/games?limit=${PAGE_SIZE}&offset=${offset}`,
		{ credentials: "include", signal },
	);
	if (!res.ok) throw new Error(`Studio games HTTP ${res.status}`);
	return (await res.json()) as StudioPage;
}

/**
 * A studio's games in the same bottom sheet as a film's cast & crew
 * filmography — opened from the studio logo under a game's title.
 */
export function GameStudioSheet({
	studio,
	currentGameId,
	onClose,
}: {
	studio: { id: number; name: string } | null;
	currentGameId: number;
	onClose: () => void;
}) {
	const [games, setGames] = useState<StudioGame[]>([]);
	const [nextOffset, setNextOffset] = useState(0);
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(false);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		if (!studio) return;
		const controller = new AbortController();
		setGames([]);
		setFailed(false);
		setLoading(true);
		fetchStudioPage(studio.id, 0, controller.signal)
			.then((page) => {
				setGames(page.games);
				setHasMore(page.hasMore);
				setNextOffset(page.nextOffset);
			})
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError") {
					return;
				}
				setFailed(true);
			})
			.finally(() => setLoading(false));
		return () => controller.abort();
	}, [studio]);

	const loadMore = useCallback(async () => {
		if (!studio || loading) return;
		setLoading(true);
		try {
			const page = await fetchStudioPage(studio.id, nextOffset);
			setGames((prev) => {
				const seen = new Set(prev.map((game) => game.igdbId));
				return [...prev, ...page.games.filter((g) => !seen.has(g.igdbId))];
			});
			setHasMore(page.hasMore);
			setNextOffset(page.nextOffset);
		} catch {
			setFailed(true);
		} finally {
			setLoading(false);
		}
	}, [studio, loading, nextOffset]);

	return (
		<DetailVaulSheet
			open={studio != null}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={studio ? `Games by ${studio.name}` : "Studio"}
			description={
				studio ? `Everything ${studio.name} made or published.` : undefined
			}
		>
			<div className="px-4 pb-10 sm:px-6">
				{failed && games.length === 0 ? (
					<p className="py-16 text-center text-muted-foreground text-sm">
						Couldn't load this studio's games. Try again later.
					</p>
				) : null}
				{!failed && !loading && games.length === 0 ? (
					<p className="py-16 text-center text-muted-foreground text-sm">
						No games found for this studio yet.
					</p>
				) : null}
				{games.length ? (
					<ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5">
						{games.map((game) => {
							const current = game.igdbId === currentGameId;
							return (
								<li key={game.igdbId} className="min-w-0 text-center">
									<Link
										href={`/games/${game.igdbId}`}
										onClick={onClose}
										aria-current={current ? "page" : undefined}
										className="group block"
									>
										<div className="relative aspect-2/3 w-full overflow-hidden rounded-2xl bg-background transition-transform duration-200 ease-out group-hover:-translate-y-1">
											{game.coverUrl ? (
												<Image
													src={tmdbCorsSrc(igdbPosterDisplayUrl(game.coverUrl))}
													crossOrigin={tmdbCrossOrigin(
														igdbPosterDisplayUrl(game.coverUrl),
													)}
													alt=""
													fill
													sizes="(max-width: 640px) 33vw, 160px"
													className="object-cover"
													unoptimized
												/>
											) : (
												<MissingArtworkPlaceholder
													label={game.title}
													className="size-full"
												/>
											)}
											{current ? (
												<span className="absolute top-2 left-2 rounded-full bg-foreground px-2.5 py-1 font-semibold text-[0.6875rem] text-background">
													This game
												</span>
											) : null}
										</div>
										<p className="mt-2 line-clamp-2 font-medium text-foreground text-xs leading-snug">
											{game.title}
										</p>
										<p className="text-[0.6875rem] text-muted-foreground tabular-nums">
											{game.year ?? "TBA"}
										</p>
									</Link>
								</li>
							);
						})}
					</ul>
				) : null}
				{loading ? (
					<div className="flex justify-center py-8">
						<Loader2
							className="size-5 animate-spin text-muted-foreground"
							aria-label="Loading games"
						/>
					</div>
				) : null}
				{hasMore && !loading ? (
					<div className="flex justify-center pt-8">
						<Button
							type="button"
							variant="ghost"
							size="pill"
							onClick={() => void loadMore()}
							className={cn(
								"h-auto min-h-11 bg-background px-6 py-2.5 font-medium",
								DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
							)}
						>
							Show more
						</Button>
					</div>
				) : null}
			</div>
		</DetailVaulSheet>
	);
}
