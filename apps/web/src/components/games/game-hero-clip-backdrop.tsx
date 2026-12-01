"use client";

import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	LISTING_DETAIL_BACKDROP_BOTTOM_SCRIM_CLASS,
	LISTING_DETAIL_BACKDROP_MASK_CLASS,
	LISTING_DETAIL_BACKDROP_TOP_SCRIM_CLASS,
	ListingDetailBackdrop,
	type ListingDetailBackdropSlide,
} from "@/components/detail/listing-detail-backdrop";
import { useListingDetailHeroArt } from "@/components/detail/listing-detail-hero-art";
import { readSaveData, shouldPlayHeroClips } from "@/lib/game-hero-clips";
import type { GameMediaClip } from "@/lib/game-media-credits-client";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

/** Steam clips run 3–5s; loop each for a calm hold (house rule: slow hero backdrops, not a slideshow). */
const CLIP_HOLD_MS = 9_000;
const CROSSFADE_S = 1.6;

/**
 * Game hero: muted gameplay clips cycle with the same blurred crossfade as the
 * still backdrop. Falls back to stills when clips are missing or unwelcome.
 */
export function GameHeroClipBackdrop({
	clips,
	fallbackSlides,
	className,
}: {
	clips: GameMediaClip[];
	fallbackSlides: ListingDetailBackdropSlide[];
	className?: string;
}) {
	const reducedMotion = useReducedMotion() ?? false;
	const softwareGpu = useSoftwareGpuRendering();
	// Start as "save data" so SSR and the first client paint both show stills (no hydration mismatch).
	const [saveData, setSaveData] = useState(true);
	useEffect(() => setSaveData(readSaveData()), []);
	const play = shouldPlayHeroClips({
		clipCount: clips.length,
		reducedMotion,
		softwareGpu,
		saveData,
	});

	const art = useListingDetailHeroArt();
	const [ownIndex, setOwnIndex] = useState(0);
	// Inside the hero art provider the shared index (and its dots) drives the clips.
	const index = art ? art.index : ownIndex;
	const videoRef = useRef<HTMLVideoElement>(null);
	const next = useCallback(
		() => setOwnIndex((i) => (i + 1) % Math.max(clips.length, 1)),
		[clips.length],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: restart the hold for each clip index.
	useEffect(() => {
		// The provider runs its own hold timer.
		if (!play || art) return;
		const id = window.setTimeout(next, CLIP_HOLD_MS);
		return () => window.clearTimeout(id);
	}, [play, index, next, art]);

	useEffect(() => {
		if (!play) return;
		const onVisibility = () => {
			const video = videoRef.current;
			if (!video) return;
			if (document.hidden) video.pause();
			else video.play().catch(() => {});
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [play]);

	if (!play) {
		return fallbackSlides.length > 0 ? (
			<ListingDetailBackdrop slides={fallbackSlides} className={className} />
		) : null;
	}
	const clip = clips[index % clips.length];
	if (!clip) return null;
	return (
		<div
			aria-hidden
			className={cn(
				"pointer-events-none absolute inset-x-0 top-0 z-0 h-(--detail-hero-backdrop-h) overflow-hidden rounded-t-[inherit]",
				className,
			)}
		>
			<div
				className={cn("absolute inset-0", LISTING_DETAIL_BACKDROP_MASK_CLASS)}
			>
				<AnimatePresence initial={false}>
					<motion.div
						key={clip.mp4Url}
						className="absolute inset-0"
						initial={{ opacity: 0, filter: "blur(12px)" }}
						animate={{ opacity: 1, filter: "blur(0px)" }}
						exit={{ opacity: 0, filter: "blur(12px)" }}
						transition={{ duration: CROSSFADE_S, ease: "easeInOut" }}
					>
						{/* Only the active clip is mounted, so only it downloads. */}
						<video
							ref={videoRef}
							className="size-full object-cover object-center"
							autoPlay
							muted
							playsInline
							preload="auto"
							loop
						>
							{clip.webmUrl ? (
								<source src={clip.webmUrl} type="video/webm" />
							) : null}
							<source src={clip.mp4Url} type="video/mp4" />
						</video>
					</motion.div>
				</AnimatePresence>
			</div>
			{/* Same treatment as ListingDetailBackdrop: the foot dissolves into the hero tint. */}
			<div className={LISTING_DETAIL_BACKDROP_BOTTOM_SCRIM_CLASS} />
			<div className={LISTING_DETAIL_BACKDROP_TOP_SCRIM_CLASS} />
		</div>
	);
}
