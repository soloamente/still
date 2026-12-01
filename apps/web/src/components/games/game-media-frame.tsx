"use client";

import { InsetFrame } from "@still/ui/components/inset-frame";
import { MonoLabel } from "@still/ui/components/mono-label";
import { SegmentLabelWithCount } from "@still/ui/components/segment-label-with-count";
import { useMemo, useRef, useState } from "react";
import {
	type GameMediaItem,
	GameMediaPlayer,
} from "@/components/games/game-media-player";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type { GameMedia } from "@/lib/game-media-credits-client";

type MediaTab = "trailers" | "gameplay" | "screens";
const MEDIA_TABS: readonly MediaTab[] = ["trailers", "gameplay", "screens"];
const ROW_COUNT = 4;
const TAB_LABEL: Record<MediaTab, string> = {
	trailers: "Trailers",
	gameplay: "Gameplay",
	screens: "Screens",
};
const TAB_UNIT: Record<MediaTab, string> = {
	trailers: "videos",
	gameplay: "clips",
	screens: "shots",
};

type Tile = {
	key: string;
	thumb: string | null;
	item: GameMediaItem;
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
							kind: "youtube",
							videoId: trailer.source.videoId,
							title: trailer.name,
						},
		}));
	}
	if (tab === "gameplay") {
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
	return media.screens.map((screen, index) => ({
		key: screen.fullUrl,
		thumb: screen.thumbUrl,
		hoverClip: null,
		item: {
			kind: "image",
			url: screen.fullUrl,
			title: `${title} screenshot ${index + 1}`,
		},
	}));
}

function MediaTile({
	tile,
	onOpen,
}: {
	tile: Tile;
	onOpen: (item: GameMediaItem) => void;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const playOnHover = () => {
		// Hover play only where hover exists — touch devices tap to open.
		if (window.matchMedia("(hover: hover)").matches)
			videoRef.current?.play().catch(() => {});
	};
	return (
		<button
			type="button"
			onClick={() => onOpen(tile.item)}
			onPointerEnter={playOnHover}
			onPointerLeave={() => videoRef.current?.pause()}
			className="group relative aspect-video overflow-hidden rounded-xl bg-card"
			aria-label={`Open ${tile.item.title}`}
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
					src={tile.thumb}
					alt=""
					loading="lazy"
					className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
				/>
			) : null}
		</button>
	);
}

/** Dark inset frame: Trailers / Gameplay / Screens, one row, "Show all" sheet. Hidden when empty. */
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
		screens: media.screens.length,
	};
	const available = MEDIA_TABS.filter((tab) => counts[tab] > 0);
	const [tab, setTab] = useState<MediaTab>(available[0] ?? "trailers");
	const [playing, setPlaying] = useState<GameMediaItem | null>(null);
	const [sheetOpen, setSheetOpen] = useState(false);
	const tiles = useMemo(() => tilesFor(media, tab, title), [media, tab, title]);
	if (available.length === 0) return null;

	const total = counts.trailers + counts.gameplay + counts.screens;
	return (
		<InsetFrame tone="background" className="mx-auto w-full max-w-6xl">
			<div className="flex flex-col items-center gap-5">
				<MonoLabel>Media · {title}</MonoLabel>
				{available.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="game-media-tabs"
						aria-label="Media type"
						value={tab}
						onChange={setTab}
						className="bg-card"
						indicatorClassName="bg-background"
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
				<div className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
					{tiles.slice(0, ROW_COUNT).map((tile) => (
						<MediaTile key={tile.key} tile={tile} onOpen={setPlaying} />
					))}
				</div>
				{total > ROW_COUNT ? (
					<button
						type="button"
						onClick={() => setSheetOpen(true)}
						className="rounded-full bg-card px-5 py-2.5"
					>
						<MonoLabel className="text-foreground">Show all {total}</MonoLabel>
					</button>
				) : null}
			</div>
			<DetailVaulSheet
				open={sheetOpen}
				onOpenChange={setSheetOpen}
				title={`${title} media`}
				appStack
			>
				<div className="flex flex-col gap-8 px-5 pb-10">
					{available.map((section) => (
						<section key={section} className="flex flex-col gap-3">
							<MonoLabel>{TAB_LABEL[section]}</MonoLabel>
							<div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
								{tilesFor(media, section, title).map((tile) => (
									<MediaTile key={tile.key} tile={tile} onOpen={setPlaying} />
								))}
							</div>
						</section>
					))}
				</div>
			</DetailVaulSheet>
			<GameMediaPlayer item={playing} onClose={() => setPlaying(null)} />
		</InsetFrame>
	);
}
