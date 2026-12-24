"use client";

import IconAppleMusic from "@still/ui/icons/apple-music";
import { cn } from "@still/ui/lib/utils";
import { useCallback, useRef, useState } from "react";

import {
	TheaterPlayer,
	type TheaterRequest,
} from "@/components/detail/theater-player";
import { PictureRail } from "@/components/home/picture-rail";
import {
	EPISODE_GLASS_BUTTON_CLASSNAME,
	EpisodePicture,
} from "@/components/tv/episode-picture";
import { HoverHint } from "@/components/ui/hover-hint";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import type { ArtistVideo, ExplicitAccess } from "@/lib/music/music-types";
import { showExplicitNotice } from "@/lib/music/show-explicit-notice";

function VideoTile({
	video,
	access,
	onOpen,
}: {
	video: ArtistVideo;
	access: ExplicitAccess;
	onOpen: (request: TheaterRequest) => void;
}) {
	const frameRef = useRef<HTMLDivElement>(null);
	const open = () => {
		if (!video.clipUrl) return showExplicitNotice("video", access);
		if (!frameRef.current) return;
		onOpen({
			item: { kind: "file", url: video.clipUrl, title: video.title },
			frame: frameRef.current,
			stills: video.imageUrl ? [video.imageUrl] : undefined,
		});
	};
	return (
		<div
			className={cn(
				cataloguePosterHoverShellClassName(),
				"w-[min(17rem,72vw)] shrink-0 sm:w-[clamp(17rem,15vw,23rem)]",
			)}
		>
			<button
				type="button"
				onClick={open}
				aria-label={`Play a clip of ${video.title}`}
				className="block w-full cursor-pointer rounded-[1.5rem] text-left outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-card"
			>
				<div ref={frameRef}>
					<EpisodePicture
						src={video.imageUrl}
						title={video.title}
						meta={[video.year, "30-second clip", video.isExplicit && "Explicit"]
							.filter(Boolean)
							.join(" · ")}
					/>
				</div>
			</button>
			<HoverHint label="Full video on Apple Music">
				<a
					href={video.url}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`Watch all of ${video.title} on Apple Music`}
					className={cn(
						"absolute right-4 bottom-4 z-30",
						EPISODE_GLASS_BUTTON_CLASSNAME,
					)}
				>
					<IconAppleMusic size={20} />
				</a>
			</HoverHint>
		</div>
	);
}

/** Music videos in a row like Continue watching: Apple's clips, the rest on Apple Music. */
export function ArtistVideos({
	videos,
	access,
}: {
	videos: ArtistVideo[];
	access: ExplicitAccess;
}) {
	const [playing, setPlaying] = useState<TheaterRequest | null>(null);
	const close = useCallback(() => setPlaying(null), []);
	if (videos.length === 0) return null;
	return (
		<div className="px-4">
			<PictureRail
				heading="Videos"
				noun="videos"
				contentKey={videos.map(({ id }) => id).join()}
				cardBleed
				headingClassName="pl-0 text-2xl sm:text-2xl"
			>
				{videos.map((video) => (
					<VideoTile
						key={video.id}
						video={video}
						access={access}
						onOpen={setPlaying}
					/>
				))}
			</PictureRail>
			<TheaterPlayer request={playing} onClose={close} lockScroll />
		</div>
	);
}
