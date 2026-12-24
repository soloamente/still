"use client";

import { Skeleton } from "@still/ui/components/skeleton";
import { cn } from "@still/ui/lib/utils";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import { SearchDialogHorizontalRail } from "@/components/home/search-dialog-horizontal-rail";
import { SearchDialogKeyboardFocusWrap } from "@/components/home/search-dialog-keyboard-focus-wrap";
import { NsfwArt } from "@/components/media/nsfw-art";
import { formatTodayYmd } from "@/lib/log-watched-date";
import { sampleMostUsedDarkRgb } from "@/lib/search-dialog-people-portrait-scrim";
import { type ShowAirTime, showAirLine } from "@/lib/show-air-line";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useShowAirTimes } from "@/lib/use-show-air-times";
import "./search-dialog-show-tiles.css";

export type SearchDialogShow = {
	id: number;
	title: string;
	posterUrl: string | null;
	backdropUrl: string | null;
	firstAirYear: string | null;
	nsfw?: boolean;
};

type ShowTilesProps = {
	shows: readonly SearchDialogShow[];
	loading?: boolean;
	label: string;
	focusedIndex: number | null;
	indexBase?: number;
	onPick: (id: number) => void;
};

const SKELETON_SLOTS = Array.from({ length: 12 }, (_, slot) => slot);

/** Two wide rows add up to the height of one row of film posters. */
const RAIL_GRID_CLASS =
	"grid h-[14.1rem] shrink-0 auto-cols-[12rem] grid-flow-col grid-rows-2 gap-2.5";
const RESULTS_GRID_CLASS = "grid grid-cols-2 gap-2.5 min-[44rem]:grid-cols-3";

function backdropSrcSet(url: string): string | undefined {
	if (!url.includes("/w1280/")) return undefined;
	return [300, 780]
		.map(
			(width) =>
				`${tmdbCorsSrc(url.replace("/w1280/", `/w${width}/`))} ${width}w`,
		)
		.join(", ");
}

function ShowTile({
	show,
	airTime,
	today,
	index,
	isFocused,
	onPick,
	className,
}: {
	show: SearchDialogShow;
	airTime: ShowAirTime | null | undefined;
	today: string;
	index: number;
	isFocused: boolean;
	onPick: (id: number) => void;
	className?: string;
}) {
	const line =
		airTime === undefined
			? null
			: showAirLine(airTime, show.firstAirYear, today);
	const art = show.backdropUrl ?? show.posterUrl;
	const [color, setColor] = useState<string | null>(null);
	const [isLoaded, setIsLoaded] = useState(false);

	return (
		<SearchDialogKeyboardFocusWrap
			focused={isFocused}
			className={cn("flex w-full min-w-0 rounded-xl", className)}
		>
			<NsfwArt
				isNsfw={show.nsfw === true && art != null}
				title={show.title}
				isWide
				className="size-full min-w-0"
			>
				<button
					type="button"
					data-search-dialog-result-index={index}
					className="show-tile group relative flex size-full min-w-0 cursor-pointer scroll-mx-14 scroll-my-10 items-end overflow-hidden rounded-xl text-left outline-none"
					style={
						color ? ({ "--show-sample": color } as CSSProperties) : undefined
					}
					data-sampled={color ? "" : undefined}
					onClick={() => onPick(show.id)}
				>
					{art ? (
						// biome-ignore lint/performance/noImgElement: TMDb already serves sized files
						<img
							src={tmdbCorsSrc(art)}
							srcSet={backdropSrcSet(art)}
							sizes="14rem"
							crossOrigin={tmdbCrossOrigin(art)}
							alt=""
							loading="lazy"
							decoding="async"
							data-loaded={isLoaded ? "" : undefined}
							onLoad={(event) => {
								// Read from the picture already here, so the color costs no request.
								setColor(sampleMostUsedDarkRgb(event.currentTarget));
								setIsLoaded(true);
							}}
							className="show-tile-art absolute inset-0 size-full object-cover motion-safe:[@media(hover:hover)]:group-hover:scale-[1.04]"
						/>
					) : null}
					<span aria-hidden className="show-tile-shade absolute inset-0" />
					<span className="relative min-w-0 flex-1 px-2.5 pb-2 text-white">
						<span className="line-clamp-2 text-pretty font-semibold text-sm leading-[1.15rem]">
							{show.title}
						</span>
						<span
							className={cn(
								"block h-4 truncate text-white/75 text-xs tabular-nums leading-4 transition-opacity duration-200",
								line ? "opacity-100" : "opacity-0",
							)}
						>
							{line}
						</span>
					</span>
				</button>
			</NsfwArt>
		</SearchDialogKeyboardFocusWrap>
	);
}

/** Popular shows in two rows of wide tiles, in the space one poster row takes. */
export function SearchDialogShowRail({
	shows,
	loading = false,
	label,
	focusedIndex,
	indexBase = 0,
	onPick,
}: ShowTilesProps) {
	const airTimeOf = useShowAirTimes(shows.map((show) => show.id));
	const today = formatTodayYmd();
	const isPlaceholder = loading && shows.length === 0;
	if (!isPlaceholder && shows.length === 0) return null;

	return (
		<SearchDialogHorizontalRail
			label={label}
			contentKey={
				isPlaceholder ? "loading" : shows.map((show) => show.id).join(",")
			}
		>
			<div className={RAIL_GRID_CLASS}>
				{isPlaceholder
					? SKELETON_SLOTS.map((slot) => (
							<Skeleton key={slot} className="size-full rounded-xl" />
						))
					: shows.map((show, offset) => (
							<ShowTile
								key={show.id}
								show={show}
								airTime={airTimeOf(show.id)}
								today={today}
								index={indexBase + offset}
								isFocused={focusedIndex === indexBase + offset}
								onPick={onPick}
								className="h-full"
							/>
						))}
			</div>
		</SearchDialogHorizontalRail>
	);
}

/** Typed results: the same wide tiles, wrapping. */
export function SearchDialogShowGrid({
	shows,
	loading = false,
	label,
	focusedIndex,
	onPick,
}: ShowTilesProps) {
	const gridRef = useRef<HTMLUListElement>(null);
	const airTimeOf = useShowAirTimes(shows.map((show) => show.id));
	const today = formatTodayYmd();

	useEffect(() => {
		if (focusedIndex == null) return;
		gridRef.current
			?.querySelector(`[data-search-dialog-result-index="${focusedIndex}"]`)
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [focusedIndex]);

	return (
		<ul ref={gridRef} aria-label={label} className={RESULTS_GRID_CLASS}>
			{loading && shows.length === 0
				? SKELETON_SLOTS.map((slot) => (
						<li key={slot} className="list-none">
							<Skeleton className="aspect-video w-full rounded-xl" />
						</li>
					))
				: null}
			{shows.map((show, index) => (
				<li key={show.id} className="min-w-0 list-none">
					<ShowTile
						show={show}
						airTime={airTimeOf(show.id)}
						today={today}
						index={index}
						isFocused={focusedIndex === index}
						onPick={onPick}
						className="aspect-video"
					/>
				</li>
			))}
		</ul>
	);
}
