"use client";

import { cn } from "@still/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { type RefObject, useEffect, useState } from "react";

import {
	DetailImageLightbox,
	detailImageLayoutId,
} from "@/components/detail/detail-image-lightbox";
import { LISTING_DETAIL_HERO_ART_HOLD_MS } from "@/components/detail/listing-detail-hero-art";
import { DetailEditorialRailFooterControls } from "@/components/movie/detail-editorial-rail-controls";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import type { MovieDetailHeroSlide } from "@/components/movie/movie-detail-hero-media";
import {
	DETAIL_EDITORIAL_RAIL_SCROLLPORT_CLASS,
	DETAIL_EDITORIAL_RAIL_SLIDE_SNAP_CLASS,
	DETAIL_EDITORIAL_STILL_PORTRAIT_RAIL_EDGE_SPACER_CLASS,
	DETAIL_EDITORIAL_STILL_PORTRAIT_SLIDE_WIDTH_CLASS,
	DETAIL_EDITORIAL_STILL_RAIL_EDGE_SPACER_CLASS,
	DETAIL_EDITORIAL_STILL_SLIDE_GAP_CLASS,
	DETAIL_EDITORIAL_STILL_SLIDE_WIDTH_CLASS,
} from "@/lib/detail-editorial-rail-chrome";
import { useDetailEditorialRailSnap } from "@/lib/detail-editorial-rail-snap";
import { isIgdbCdnUrl, isSteamCdnUrl } from "@/lib/igdb-image-url";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

/** Inset image edge — pure black/white at 10% (not tinted neutrals). */
const STILL_IMAGE_OUTLINE_CLASS =
	"outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10";

/** Cinematic rail height — 16:9 frame plus vertical breathing room. */
const STILL_RAIL_MIN_HEIGHT_CLASS = "min-h-[min(24rem,52vh)]";

/**
 * The rail spans the whole detail card (edge to edge, clipped by its rounded
 * corners), so the neighbouring stills peek in at the page edges.
 */
const STILL_RAIL_FULL_BLEED_CLASS =
	"relative left-1/2 w-screen max-w-none -translate-x-1/2";

function isPortraitStillSlide(slide: MovieDetailHeroSlide): boolean {
	return (
		typeof slide.aspectRatio === "number" &&
		Number.isFinite(slide.aspectRatio) &&
		slide.aspectRatio > 0 &&
		slide.aspectRatio < 1
	);
}

function StillsRailEdgeSpacer({ portrait }: { portrait?: boolean }) {
	return (
		<li
			aria-hidden
			className={cn(
				portrait
					? DETAIL_EDITORIAL_STILL_PORTRAIT_RAIL_EDGE_SPACER_CLASS
					: DETAIL_EDITORIAL_STILL_RAIL_EDGE_SPACER_CLASS,
				"pointer-events-none shrink-0 list-none",
			)}
		/>
	);
}

/** Inactive neighbours: washed out (no blur), so the centered still leads. */
const STILL_SLIDE_INACTIVE_CLASS = "opacity-35 saturate-50";

/** `cover` = cinematic crop (movie/TV backdrops); `contain` = full frame (mixed person gallery). */
export type DetailStillsImageFit = "cover" | "contain";

function MovieDetailStillSlide({
	slide,
	isActive,
	onSelect,
	onOpen,
	shouldSuppressRailClick,
	layoutScope,
	imageFit = "cover",
	className,
}: {
	slide: MovieDetailHeroSlide;
	isActive: boolean;
	onSelect: () => void;
	/** Opens the full-screen viewer on this slide. */
	onOpen: () => void;
	shouldSuppressRailClick: () => boolean;
	layoutScope: string;
	imageFit?: DetailStillsImageFit;
	className?: string;
}) {
	const handleSlideClick = () => {
		if (shouldSuppressRailClick()) return;
		if (!isActive) onSelect();
		onOpen();
	};

	// Person gallery sends TMDb aspect_ratio so each card matches the image format.
	const aspectRatio =
		typeof slide.aspectRatio === "number" &&
		Number.isFinite(slide.aspectRatio) &&
		slide.aspectRatio > 0
			? slide.aspectRatio
			: null;
	const isPortraitCard = aspectRatio != null && aspectRatio < 1;
	// When the card ratio matches the asset, cover fills cleanly; otherwise contain.
	const objectFitClass =
		aspectRatio != null || imageFit === "cover"
			? "object-cover"
			: "object-contain";

	return (
		<li
			data-still-slide
			className={cn(
				isPortraitCard
					? DETAIL_EDITORIAL_STILL_PORTRAIT_SLIDE_WIDTH_CLASS
					: DETAIL_EDITORIAL_STILL_SLIDE_WIDTH_CLASS,
				DETAIL_EDITORIAL_RAIL_SLIDE_SNAP_CLASS,
				"group/still shrink-0 list-none transition-[opacity,filter,transform] duration-(--page-fade-dur) ease-(--page-fade-ease) motion-reduce:transition-none",
				!isActive && STILL_SLIDE_INACTIVE_CLASS,
				className,
			)}
		>
			<button
				type="button"
				data-rail-draggable
				className="block w-full cursor-zoom-in rounded-[1.25rem] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card md:rounded-[1.5rem]"
				aria-label={`Open ${slide.label} full screen`}
				onClick={handleSlideClick}
			>
				<motion.figure
					data-detail-image={detailImageLayoutId(layoutScope, slide.key)}
					className={cn(
						"relative overflow-hidden rounded-[1.25rem] bg-background md:rounded-[1.5rem]",
						aspectRatio == null && "aspect-video",
					)}
					style={
						aspectRatio != null
							? { aspectRatio: String(aspectRatio) }
							: undefined
					}
				>
					<Image
						src={tmdbCorsSrc(slide.src)}
						alt={slide.label}
						fill
						className={cn(objectFitClass, STILL_IMAGE_OUTLINE_CLASS)}
						sizes={
							isPortraitCard
								? "(max-width: 768px) 70vw, 20rem"
								: "(max-width: 768px) 88vw, 80rem"
						}
						draggable={false}
						// Catalogue stills are already sized on the CDN.
						unoptimized={
							isTmdbCdnUrl(slide.src) ||
							isIgdbCdnUrl(slide.src) ||
							isSteamCdnUrl(slide.src)
						}
						crossOrigin={tmdbCrossOrigin(slide.src)}
					/>
				</motion.figure>
			</button>
		</li>
	);
}

/** True while at least a fifth of the element is on screen (the rail only advances then). */
function useInView(ref: RefObject<Element | null>): boolean {
	const [inView, setInView] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const observer = new IntersectionObserver(
			(entries) => setInView(entries.some((entry) => entry.isIntersecting)),
			{ threshold: 0.2 },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [ref]);
	return inView;
}

/**
 * Movie / TV detail — editorial backgrounds rail (TMDb backdrops).
 * Matches reviews carousel snap, wheel, and inactive-slide treatment.
 */
export function MovieDetailStillsCarousel({
	screenshots,
	titleSlug,
	imageFit = "cover",
	showDownload = true,
	ariaLabel = "Backgrounds",
	controlsAriaLabel = "Background slides",
	layoutScope = "stills",
	kindLabel = "Still",
	className,
}: {
	screenshots: MovieDetailHeroSlide[];
	/** Shared-layout namespace so stills and posters rails never collide. */
	layoutScope?: string;
	/** Viewer noun for screen readers (“Still”, “Photo”). */
	kindLabel?: string;
	/** Film/show title for download filenames. */
	titleSlug: string;
	imageFit?: DetailStillsImageFit;
	/** Film stills can be saved. Logo slides leave this off. */
	showDownload?: boolean;
	ariaLabel?: string;
	controlsAriaLabel?: string;
	className?: string;
}) {
	const {
		railRef,
		activeSlideIndex,
		totalSlides,
		isDragging,
		gotoSlide,
		nextSlide,
		prevSlide,
		shouldSuppressRailClick,
	} = useDetailEditorialRailSnap({
		slideCount: screenshots.length,
		slideSelector: "[data-still-slide]",
	});
	const [viewerIndex, setViewerIndex] = useState<number | null>(null);
	const reduceMotion = useReducedMotion();
	const inView = useInView(railRef);
	// Bumped each time the hold resumes, so the progress fill restarts with the timer.
	const [resumeCount, setResumeCount] = useState(0);
	const cycling =
		totalSlides > 1 &&
		!reduceMotion &&
		inView &&
		viewerIndex == null &&
		!isDragging;

	useEffect(() => {
		if (cycling) setResumeCount((count) => count + 1);
	}, [cycling]);

	// Same calm hold as the hero backdrop; any manual move restarts it from that still.
	useEffect(() => {
		if (!cycling) return;
		const id = window.setTimeout(() => {
			gotoSlide((activeSlideIndex + 1) % totalSlides);
		}, LISTING_DETAIL_HERO_ART_HOLD_MS);
		return () => window.clearTimeout(id);
	}, [cycling, activeSlideIndex, totalSlides, gotoSlide]);

	if (screenshots.length === 0) return null;

	const firstSlide = screenshots[0];
	const lastSlide = screenshots[screenshots.length - 1];
	if (!firstSlide || !lastSlide) return null;

	const firstIsPortrait = isPortraitStillSlide(firstSlide);
	const lastIsPortrait = isPortraitStillSlide(lastSlide);

	return (
		<div className={cn("flex flex-col", className)}>
			<section
				className={cn("isolate", STILL_RAIL_FULL_BLEED_CLASS)}
				aria-label={ariaLabel}
			>
				<motion.div
					ref={railRef}
					layoutScroll
					className={cn(
						DETAIL_EDITORIAL_RAIL_SCROLLPORT_CLASS,
						isDragging && "cursor-grabbing",
						STILL_RAIL_MIN_HEIGHT_CLASS,
					)}
				>
					{/* items-center: mixed portrait/landscape cards share a mid-line, not stretch. */}
					<ul className="flex min-h-full w-max items-center">
						<StillsRailEdgeSpacer portrait={firstIsPortrait} />
						{screenshots.map((slide, index) => (
							<MovieDetailStillSlide
								key={slide.key}
								slide={slide}
								isActive={index === activeSlideIndex}
								onSelect={() => gotoSlide(index)}
								onOpen={() => setViewerIndex(index)}
								shouldSuppressRailClick={shouldSuppressRailClick}
								layoutScope={layoutScope}
								imageFit={imageFit}
								className={
									index > 0 ? DETAIL_EDITORIAL_STILL_SLIDE_GAP_CLASS : undefined
								}
							/>
						))}
						<StillsRailEdgeSpacer portrait={lastIsPortrait} />
					</ul>
				</motion.div>
			</section>

			<DetailEditorialRailFooterControls
				totalSlides={totalSlides}
				activeSlideIndex={activeSlideIndex}
				onPrev={prevSlide}
				onNext={nextSlide}
				onGoto={gotoSlide}
				ariaLabel={controlsAriaLabel}
				arrowsOnMobileOnly
				hold={{
					holdMs: LISTING_DETAIL_HERO_ART_HOLD_MS,
					holdKey: cycling ? `${activeSlideIndex}-${resumeCount}` : null,
				}}
			/>

			<DetailImageLightbox
				slides={screenshots}
				index={viewerIndex}
				onIndexChange={(next) => {
					setViewerIndex(next);
					gotoSlide(next);
				}}
				onClose={() => setViewerIndex(null)}
				layoutScope={layoutScope}
				titleSlug={titleSlug}
				showDownload={showDownload}
				kindLabel={kindLabel}
			/>
		</div>
	);
}

/** About-tab backgrounds rail when TMDb backdrops exist. */
export function MovieDetailStillsSection({
	screenshots,
	title,
	heading,
	sectionId,
	kindLabel = "Still",
	imageFit = "cover",
	showDownload = true,
	ariaLabel = "Backgrounds",
	controlsAriaLabel = "Background slides",
	className,
}: {
	screenshots: MovieDetailHeroSlide[];
	title: string;
	/** Visible section title (film/TV About: “Stills”); omit for a headerless rail. */
	heading?: string;
	/** Scroll anchor for the right-rail section legend. */
	sectionId?: string;
	/** Viewer noun (“Still”, “Screenshot”) — also used in the subtitle count. */
	kindLabel?: string;
	/** Person galleries pass `contain` so portrait/poster tags are not cropped. */
	imageFit?: DetailStillsImageFit;
	showDownload?: boolean;
	ariaLabel?: string;
	controlsAriaLabel?: string;
	className?: string;
}) {
	if (screenshots.length === 0) return null;

	const carousel = (
		<MovieDetailStillsCarousel
			screenshots={screenshots}
			titleSlug={title}
			imageFit={imageFit}
			showDownload={showDownload}
			ariaLabel={ariaLabel}
			controlsAriaLabel={controlsAriaLabel}
			kindLabel={kindLabel}
			className={className}
		/>
	);

	if (!heading) return carousel;

	const noun = kindLabel.toLowerCase();
	const countLabel = `${screenshots.length} ${screenshots.length === 1 ? noun : `${noun}s`}`;

	return (
		<MovieDetailBodySection
			id={sectionId}
			title={heading}
			subtitle={`${countLabel} · tap one to view it full size`}
			className="pt-2 pb-2"
			contentClassName="mt-8"
		>
			{carousel}
		</MovieDetailBodySection>
	);
}
