"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";

import { PosterSampledScrim } from "@/components/movie/poster-sampled-scrim";
import type { GameRelatedGame } from "@/lib/game-extras-client";
import {
	HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
	HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useHorizontalRailPointerDrag } from "@/lib/use-horizontal-rail-pointer-drag";
import { useHorizontalScrollFades } from "@/lib/use-horizontal-scroll-fades";

export function GamePosterCard({
	game,
	badge,
	current = false,
}: {
	game: GameRelatedGame;
	badge?: string | null;
	current?: boolean;
}) {
	const body = (
		<>
			<div
				className={cn(
					"relative aspect-2/3 w-full overflow-hidden rounded-2xl bg-background transition-transform duration-200 ease-out",
					!current &&
						"motion-reduce:transition-none [@media(hover:hover)]:group-hover:-translate-y-1",
				)}
			>
				{game.coverUrl ? (
					<Image
						src={tmdbCorsSrc(igdbPosterDisplayUrl(game.coverUrl))}
						crossOrigin={tmdbCrossOrigin(igdbPosterDisplayUrl(game.coverUrl))}
						alt=""
						fill
						sizes="160px"
						className="object-cover"
						unoptimized
					/>
				) : (
					<span className="absolute inset-0 grid place-items-center px-2 text-center text-muted-foreground text-xs">
						No cover
					</span>
				)}
				{badge ? (
					/* Cast-card treatment: the cover's own colour fades up behind the label. */
					<PosterSampledScrim
						posterUrl={game.coverUrl}
						hideOnHover={false}
						className="px-3 pb-3 sm:px-3"
					>
						<span
							className={cn(
								"font-semibold text-white text-xs leading-tight [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]",
								current && "text-sm",
							)}
						>
							{badge}
						</span>
					</PosterSampledScrim>
				) : null}
			</div>
			<p className="mt-2 line-clamp-2 text-pretty font-medium text-foreground text-sm leading-snug">
				{game.title}
			</p>
			<p className="text-muted-foreground text-xs tabular-nums">
				{game.year ?? "TBA"}
			</p>
		</>
	);
	const className =
		"group block w-32 shrink-0 sm:w-36 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";
	return current ? (
		<div className={className} aria-current="page">
			{body}
		</div>
	) : (
		<Link href={`/games/${game.igdbId}`} className={className}>
			{body}
		</Link>
	);
}

/** Sideways row of game covers: centred when short, faded at the ends when not. */
export function GamePosterRail({
	contentKey,
	children,
	scrollToCurrent = false,
}: {
	/** Changes when the games change, so the edge fades re-measure. */
	contentKey: string;
	children: ReactNode;
	scrollToCurrent?: boolean;
}) {
	const railRef = useRef<HTMLDivElement>(null);
	const { showStartFade, showEndFade } = useHorizontalScrollFades(
		railRef,
		true,
		contentKey,
	);
	const { isDragging, shouldSuppressClick } =
		useHorizontalRailPointerDrag(railRef);

	useEffect(() => {
		if (!scrollToCurrent) return;
		const rail = railRef.current;
		const current = rail?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!rail || !current) return;
		// Centre "this game" in the rail without scrolling the page.
		rail.scrollLeft =
			current.offsetLeft - rail.clientWidth / 2 + current.clientWidth / 2;
	}, [scrollToCurrent]);

	const fade = "transition-opacity duration-200 motion-reduce:transition-none";
	return (
		<div className="relative min-w-0">
			<div
				aria-hidden
				className={cn(
					HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
					fade,
					showStartFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
					fade,
					showEndFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				ref={railRef}
				data-lenis-prevent-horizontal
				// A drag that ends on a cover must not open that game.
				onClickCapture={(event) => {
					if (!shouldSuppressClick()) return;
					event.preventDefault();
					event.stopPropagation();
				}}
				className={cn(
					"scrollbar-none overflow-x-auto overscroll-x-contain pt-1 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
					isDragging && "cursor-grabbing select-none",
				)}
			>
				<div className="mx-auto flex w-max gap-4 px-1">{children}</div>
			</div>
		</div>
	);
}
