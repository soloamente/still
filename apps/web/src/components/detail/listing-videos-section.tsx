"use client";

import { SegmentLabelWithCount } from "@still/ui/components/segment-label-with-count";
import IconMediaPlayFilled from "@still/ui/icons/media-play-filled";
import { cn } from "@still/ui/lib/utils";
import { useCallback, useRef, useState } from "react";

import {
	TheaterPlayer,
	type TheaterRequest,
} from "@/components/detail/theater-player";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { buildListingTrailerPlayerSrc } from "@/lib/listing-trailer-embed-src";
import type {
	ListingVideo,
	ListingVideos,
	ListingVideoTab,
} from "@/lib/listing-videos";
import { MOVIE_DETAIL_SECTION } from "@/lib/movie-detail-sections";

const TABS: readonly ListingVideoTab[] = ["trailers", "clips", "extras"];
const TAB_LABEL: Record<ListingVideoTab, string> = {
	trailers: "Trailers",
	clips: "Clips",
	extras: "Extras",
};
const FIRST_COUNT = 4;

function VideoTile({
	video,
	onOpen,
}: {
	video: ListingVideo;
	onOpen: (request: TheaterRequest) => void;
}) {
	const frameRef = useRef<HTMLSpanElement>(null);
	const imageRef = useRef<HTMLImageElement>(null);
	const open = () => {
		const src = buildListingTrailerPlayerSrc(
			"YouTube",
			video.key,
			window.location.origin,
		);
		if (!frameRef.current || !src) return;
		onOpen({
			item: { kind: "embed", src, title: video.name },
			frame: frameRef.current,
			stills: imageRef.current ? [imageRef.current.src] : undefined,
		});
	};
	return (
		<button
			type="button"
			onClick={open}
			aria-label={`Play ${video.name}`}
			className="group flex w-full min-w-0 flex-col gap-2 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
		>
			<span
				ref={frameRef}
				className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-background"
			>
				{/* biome-ignore lint/performance/noImgElement: YouTube thumbnails are already sized. */}
				<img
					ref={imageRef}
					src={`https://i.ytimg.com/vi/${video.key}/mqdefault.jpg`}
					alt=""
					width={320}
					height={180}
					loading="lazy"
					className="size-full object-cover"
				/>
				<span
					aria-hidden
					className="pointer-events-none absolute inset-0 flex items-center justify-center bg-absolute-black/0 transition-colors duration-200 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:bg-absolute-black/25"
				>
					<IconMediaPlayFilled className="size-7 text-pure-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] transition-opacity duration-200 ease-out group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" />
				</span>
			</span>
			<span className="line-clamp-2 px-1 font-medium text-foreground text-sm leading-snug">
				{video.name}
			</span>
		</button>
	);
}

/** Trailers, clips and behind-the-scenes videos for a film or show. */
export function ListingVideosSection({ videos }: { videos: ListingVideos }) {
	const available = TABS.filter((tab) => videos[tab].length > 0);
	const [tab, setTab] = useState<ListingVideoTab>(available[0] ?? "trailers");
	const [isExpanded, setIsExpanded] = useState(false);
	const [playing, setPlaying] = useState<TheaterRequest | null>(null);
	const closeTheater = useCallback(() => setPlaying(null), []);
	if (available.length === 0) return null;

	const all = videos[tab];
	const shown = isExpanded ? all : all.slice(0, FIRST_COUNT);
	const changeTab = (next: ListingVideoTab) => {
		setTab(next);
		setIsExpanded(false);
	};
	return (
		<MovieDetailBodySection
			id={MOVIE_DETAIL_SECTION.videos}
			title={available.length > 1 ? "Videos" : TAB_LABEL[tab]}
		>
			<div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-6">
				{available.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="listing-video-tabs"
						aria-label="Video type"
						value={tab}
						onChange={changeTab}
						options={available.map((id) => ({
							id,
							label: (
								<SegmentLabelWithCount
									label={TAB_LABEL[id]}
									count={`${videos[id].length} videos`}
								/>
							),
						}))}
					/>
				) : null}
				<ul className="flex w-full flex-wrap justify-center gap-x-3 gap-y-6">
					{shown.map((video) => (
						<li
							key={video.key}
							className="w-[calc((100%-0.75rem)/2)] md:w-[calc((100%-2.25rem)/4)]"
						>
							<VideoTile video={video} onOpen={setPlaying} />
						</li>
					))}
				</ul>
				{all.length > FIRST_COUNT ? (
					<DetailMotionButton
						type="button"
						aria-expanded={isExpanded}
						onClick={() => setIsExpanded((prev) => !prev)}
						className={cn(
							"inline-flex min-h-11 min-w-32 items-center justify-center rounded-full bg-background px-5 font-medium text-foreground text-sm tabular-nums",
							"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						)}
					>
						{isExpanded ? "Show fewer" : `Show all ${all.length}`}
					</DetailMotionButton>
				) : null}
			</div>
			<TheaterPlayer request={playing} onClose={closeTheater} lockScroll />
		</MovieDetailBodySection>
	);
}
