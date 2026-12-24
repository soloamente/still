"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";
import { HomeTasteHeroStillsCarousel } from "@/components/home/home-taste-hero-stills-carousel";
import { HomeTasteHeroYouTubeTrailer } from "@/components/home/home-taste-hero-youtube-trailer";
import {
	HOME_TASTE_HERO_MEDIA_OVERSCAN_CLASSNAME,
	HOME_TASTE_HERO_SCRIM_BOTTOM_VERTICAL_CLASSNAME,
	HOME_TASTE_HERO_SCRIM_CARD_FADE_CLASSNAME,
	HOME_TASTE_HERO_SCRIM_SIDE_CLASSNAME,
	HOME_TASTE_HERO_SHELL_MEDIA_CLASSNAME,
	HOME_TASTE_HERO_TRAILER_IFRAME_CLASSNAME,
} from "@/lib/home-taste-hero-layout";
import { parseTasteHeroYouTubeEmbed } from "@/lib/home-taste-hero-youtube-embed";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Backdrop + optional trailer for the taste hero — colocated with controls (no context sync). */
export function HomeTasteHeroMediaLayer({
	tmdbId,
	backdropUrl,
	trailerSrc,
}: {
	tmdbId: number;
	backdropUrl: string | null;
	trailerSrc: string | null;
}) {
	// Remount clears age-gate block state when the spotlight title/trailer changes.
	return (
		<HomeTasteHeroMediaLayerBody
			key={`${tmdbId}:${trailerSrc ?? ""}`}
			tmdbId={tmdbId}
			backdropUrl={backdropUrl}
			trailerSrc={trailerSrc}
		/>
	);
}

function HomeTasteHeroMediaLayerBody({
	tmdbId,
	backdropUrl,
	trailerSrc,
}: {
	tmdbId: number;
	backdropUrl: string | null;
	trailerSrc: string | null;
}) {
	// Age-restricted / non-embeddable YouTube titles hide the player and keep the still.
	const [trailerBlocked, setTrailerBlocked] = useState(false);

	const youtubeEmbed =
		trailerSrc && !trailerBlocked
			? parseTasteHeroYouTubeEmbed(trailerSrc)
			: null;
	const showVimeoIframe =
		Boolean(trailerSrc) && !trailerBlocked && youtubeEmbed == null;
	const hasActiveTrailer = Boolean(youtubeEmbed || showVimeoIframe);

	return (
		<div className={HOME_TASTE_HERO_SHELL_MEDIA_CLASSNAME} aria-hidden>
			<div className="relative size-full">
				{hasActiveTrailer && backdropUrl ? (
					<div
						className={cn("absolute", HOME_TASTE_HERO_MEDIA_OVERSCAN_CLASSNAME)}
					>
						{/* biome-ignore lint/performance/noImgElement: single static plate under the trailer iframe */}
						<img
							key={`hero-backdrop-${tmdbId}`}
							src={tmdbCorsSrc(backdropUrl)}
							crossOrigin={tmdbCrossOrigin(backdropUrl)}
							alt=""
							className="absolute inset-0 size-full object-cover object-[center_52%] sm:object-[center_42%] min-[2000px]:object-[center_48%]"
							decoding="async"
							fetchPriority="high"
						/>
					</div>
				) : hasActiveTrailer ? (
					<div
						className={cn(
							"absolute bg-background",
							HOME_TASTE_HERO_MEDIA_OVERSCAN_CLASSNAME,
						)}
					/>
				) : (
					<HomeTasteHeroStillsCarousel
						key={`hero-stills-${tmdbId}`}
						tmdbId={tmdbId}
						fallbackBackdropUrl={backdropUrl}
					/>
				)}
				{youtubeEmbed ? (
					<HomeTasteHeroYouTubeTrailer
						key={`hero-trailer-yt-${tmdbId}-${youtubeEmbed.videoId}`}
						videoId={youtubeEmbed.videoId}
						origin={youtubeEmbed.origin}
						className={HOME_TASTE_HERO_TRAILER_IFRAME_CLASSNAME}
						onBlocked={() => setTrailerBlocked(true)}
					/>
				) : null}
				{showVimeoIframe && trailerSrc ? (
					<iframe
						key={`hero-trailer-${tmdbId}`}
						title="Background film trailer"
						tabIndex={-1}
						src={trailerSrc}
						loading="eager"
						referrerPolicy="strict-origin-when-cross-origin"
						className={HOME_TASTE_HERO_TRAILER_IFRAME_CLASSNAME}
						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
					/>
				) : null}
				<div className={HOME_TASTE_HERO_SCRIM_BOTTOM_VERTICAL_CLASSNAME} />
				<div className={HOME_TASTE_HERO_SCRIM_SIDE_CLASSNAME} />
				<div className={HOME_TASTE_HERO_SCRIM_CARD_FADE_CLASSNAME} />
			</div>
		</div>
	);
}
