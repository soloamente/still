"use client";

import { SegmentLabelWithCount } from "@still/ui/components/segment-label-with-count";
import IconMediaPlayFilled from "@still/ui/icons/media-play-filled";
import { cn } from "@still/ui/lib/utils";
import { useCallback, useMemo, useRef, useState } from "react";
import {
	type TheaterItem,
	TheaterPlayer,
	type TheaterRequest,
} from "@/components/detail/theater-player";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type { GameMedia } from "@/lib/game-media-credits-client";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

/** Screenshots live in the shared stills carousel, not here. */
type MediaTab = "trailers" | "gameplay";
const MEDIA_TABS: readonly MediaTab[] = ["trailers", "gameplay"];
const ROW_COUNT = 4;
const TAB_LABEL: Record<MediaTab, string> = {
	trailers: "Trailers",
	gameplay: "Gameplay",
};
const TAB_UNIT: Record<MediaTab, string> = {
	trailers: "videos",
	gameplay: "clips",
};

type Tile = {
	key: string;
	thumb: string | null;
	item: TheaterItem;
	hoverClip: { mp4Url: string; webmUrl: string | null } | null;
};

function tilesFor(media: GameMedia, tab: MediaTab, title: string): Tile[] {
	if (tab === "trailers") {
		return media.trailers.map((trailer) => ({
			key: trailer.id,
			thumb: trailer.thumbnailUrl,
			hoverClip: null,
			item:
				trailer.source.kind === "hls"
					? { kind: "hls", url: trailer.source.url, title: trailer.name }
					: {
							kind: "embed",
							src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.source.videoId)}?autoplay=1`,
							title: trailer.name,
						},
		}));
	}
	return media.clips.map((clip, index) => ({
		key: clip.mp4Url,
		thumb: null,
		hoverClip: clip,
		item: {
			kind: "clip",
			mp4Url: clip.mp4Url,
			webmUrl: clip.webmUrl,
			title: `${title} gameplay ${index + 1}`,
		},
	}));
}

const FOCUS_RING_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function MediaTile({
	tile,
	onOpen,
	captioned = false,
}: {
	tile: Tile;
	onOpen: (request: TheaterRequest) => void;
	/** Sheet tiles print the video name under the frame. */
	captioned?: boolean;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const imageRef = useRef<HTMLImageElement>(null);
	const frameRef = useRef<HTMLSpanElement>(null);
	const open = () => {
		if (!frameRef.current) return;
		videoRef.current?.pause();
		onOpen({
			item: tile.item,
			frame: frameRef.current,
			picture: videoRef.current ?? imageRef.current,
		});
	};
	const playOnHover = () => {
		// Hover play only where hover exists — touch devices tap to open.
		if (window.matchMedia("(hover: hover)").matches)
			videoRef.current?.play().catch(() => {});
	};
	return (
		<button
			type="button"
			onClick={open}
			onPointerEnter={playOnHover}
			onPointerLeave={() => videoRef.current?.pause()}
			className={cn(
				"group flex w-full min-w-0 flex-col gap-2 rounded-2xl text-left",
				FOCUS_RING_CLASS,
			)}
			aria-label={`Play ${tile.item.title}`}
		>
			<span
				ref={frameRef}
				className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-background"
			>
				{tile.hoverClip ? (
					<video
						ref={videoRef}
						muted
						loop
						playsInline
						preload="metadata"
						className="size-full object-cover"
					>
						{tile.hoverClip.webmUrl ? (
							<source src={tile.hoverClip.webmUrl} type="video/webm" />
						) : null}
						<source src={tile.hoverClip.mp4Url} type="video/mp4" />
					</video>
				) : tile.thumb ? (
					// biome-ignore lint/performance/noImgElement: Steam/IGDB/YouTube CDN thumbs render unoptimized.
					<img
						ref={imageRef}
						src={tmdbCorsSrc(tile.thumb)}
						crossOrigin={tmdbCrossOrigin(tile.thumb)}
						alt=""
						loading="lazy"
						className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
					/>
				) : null}
				{/* Plain play mark (no well), fades in on hover where hover exists. */}
				<span
					aria-hidden
					className="pointer-events-none absolute inset-0 flex items-center justify-center bg-absolute-black/0 transition-colors duration-200 ease-out group-hover:bg-absolute-black/25 motion-reduce:transition-none"
				>
					<IconMediaPlayFilled className="size-7 text-pure-white opacity-90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] transition-[opacity,transform] duration-200 ease-out group-hover:scale-110 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:opacity-0" />
				</span>
			</span>
			{captioned ? (
				<span className="line-clamp-1 px-1 font-medium text-foreground text-sm">
					{tile.item.title}
				</span>
			) : null}
		</button>
	);
}

/** Everything in one sheet: centered header, same pill switch as the section, captioned grid. */
function GameMediaSheet({
	open,
	onOpenChange,
	media,
	title,
	available,
	counts,
	initialTab,
	onOpen,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	media: GameMedia;
	title: string;
	available: readonly MediaTab[];
	counts: Record<MediaTab, number>;
	initialTab: MediaTab;
	onOpen: (request: TheaterRequest) => void;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const [tab, setTab] = useState<MediaTab>(initialTab);
	const tiles = useMemo(() => tilesFor(media, tab, title), [media, tab, title]);
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		open,
		`${tab}:${tiles.length}`,
	);
	const heading = available.length > 1 ? "Trailers & gameplay" : TAB_LABEL[tab];

	return (
		<DetailVaulSheet
			open={open}
			onOpenChange={onOpenChange}
			title={`${heading} — ${title}`}
			description={`Every trailer and gameplay clip for ${title}.`}
			appStack
		>
			<div className="relative isolate flex min-h-0 w-full flex-1 flex-col">
				<DetailDrawerScrollBody scrollRef={scrollRef}>
					<div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-8">
						<div className="text-center">
							<p className="text-muted-foreground text-xs uppercase tracking-wider">
								{title}
							</p>
							<h2 className="mt-2 font-semibold text-2xl tracking-tight">
								{heading}
							</h2>
						</div>
						{available.length > 1 ? (
							<SegmentedPillToolbar
								layoutId="game-media-sheet-tabs"
								aria-label="Media type"
								value={tab}
								onChange={setTab}
								options={available.map((id) => ({
									id,
									label: (
										<SegmentLabelWithCount
											label={TAB_LABEL[id]}
											count={`${counts[id]} ${TAB_UNIT[id]}`}
										/>
									),
								}))}
							/>
						) : (
							<p className="-mt-6 text-muted-foreground text-sm tabular-nums">
								{counts[tab]} {TAB_UNIT[tab]}
							</p>
						)}
						<ul className="grid w-full grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
							{tiles.map((tile) => (
								<li key={tile.key} className="min-w-0">
									<MediaTile tile={tile} onOpen={onOpen} captioned />
								</li>
							))}
						</ul>
					</div>
				</DetailDrawerScrollBody>
				<SheetScrollScrims
					showHeaderFade={showHeaderFade}
					showFooterFade={showFooterFade}
					footerTone="filmography"
				/>
			</div>
		</DetailVaulSheet>
	);
}

/**
 * Tile width for a row of up to `columns` videos. Both tabs use the fuller tab's
 * columns, so a video keeps its size when you switch; a shorter row centres.
 */
function mediaRowLayout(columns: number): { row: string; tile: string } {
	if (columns === 1) return { row: "max-w-2xl", tile: "w-full" };
	if (columns === 2) {
		return { row: "max-w-4xl", tile: "w-full sm:w-[calc((100%-0.75rem)/2)]" };
	}
	if (columns === 3) {
		return { row: "", tile: "w-full sm:w-[calc((100%-1.5rem)/3)]" };
	}
	return {
		row: "",
		tile: "w-[calc((100%-0.75rem)/2)] md:w-[calc((100%-2.25rem)/4)]",
	};
}

/** Trailers & gameplay (film section shell): one row, "Show all" sheet. Hidden when empty. */
export function GameMediaFrame({
	media,
	title,
}: {
	media: GameMedia;
	title: string;
}) {
	const counts: Record<MediaTab, number> = {
		trailers: media.trailers.length,
		gameplay: media.clips.length,
	};
	const available = MEDIA_TABS.filter((tab) => counts[tab] > 0);
	const [tab, setTab] = useState<MediaTab>(available[0] ?? "trailers");
	const [playing, setPlaying] = useState<TheaterRequest | null>(null);
	const [sheetOpen, setSheetOpen] = useState(false);
	const closeTheater = useCallback(() => setPlaying(null), []);
	const tiles = useMemo(() => tilesFor(media, tab, title), [media, tab, title]);
	if (available.length === 0) return null;

	const total = counts[tab];
	const layout = mediaRowLayout(
		Math.min(ROW_COUNT, Math.max(counts.trailers, counts.gameplay)),
	);
	return (
		<MovieDetailBodySection
			id={GAME_DETAIL_SECTION.media}
			title={available.length > 1 ? "Trailers & gameplay" : TAB_LABEL[tab]}
		>
			<div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5">
				{available.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="game-media-tabs"
						aria-label="Media type"
						value={tab}
						onChange={setTab}
						options={available.map((id) => ({
							id,
							label: (
								<SegmentLabelWithCount
									label={TAB_LABEL[id]}
									count={`${counts[id]} ${TAB_UNIT[id]}`}
								/>
							),
						}))}
					/>
				) : null}
				<div
					className={cn(
						"flex w-full flex-wrap justify-center gap-3",
						layout.row,
					)}
				>
					{tiles.slice(0, ROW_COUNT).map((tile) => (
						<div key={tile.key} className={layout.tile}>
							<MediaTile tile={tile} onOpen={setPlaying} />
						</div>
					))}
				</div>
				{total > ROW_COUNT ? (
					<DetailMotionButton
						type="button"
						onClick={() => setSheetOpen(true)}
						className={cn(
							"inline-flex items-center justify-center rounded-full bg-background px-5 py-2.5 font-medium text-foreground text-sm",
							"transition-colors duration-200 ease-out motion-reduce:transition-none",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
							FOCUS_RING_CLASS,
						)}
					>
						View all
					</DetailMotionButton>
				) : null}
			</div>
			<GameMediaSheet
				key={sheetOpen ? "open" : "closed"}
				open={sheetOpen}
				onOpenChange={setSheetOpen}
				media={media}
				title={title}
				available={available}
				counts={counts}
				initialTab={tab}
				onOpen={setPlaying}
			/>
			<TheaterPlayer
				request={playing}
				onClose={closeTheater}
				lockScroll={!sheetOpen}
			/>
		</MovieDetailBodySection>
	);
}
