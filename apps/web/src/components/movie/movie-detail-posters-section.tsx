"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import {
	DetailImageLightbox,
	detailImageLayoutId,
} from "@/components/detail/detail-image-lightbox";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import type { MovieDetailHeroSlide } from "@/components/movie/movie-detail-hero-media";
import { MOVIE_DETAIL_SECTION } from "@/lib/movie-detail-sections";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

const POSTER_ASPECT_RATIO = 2 / 3;
const POSTERS_LAYOUT_SCOPE = "posters";

/** TMDb `/t/p/w500/…` → `/t/p/original/…` so the viewer and download get full size. */
function tmdbOriginalSize(src: string): string | null {
	if (!isTmdbCdnUrl(src)) return null;
	return src.replace(/\/t\/p\/[^/]+\//, "/t/p/original/");
}

/**
 * Film/TV About — every TMDb poster for the title (theatrical, international,
 * character one-sheets) as a scrollable row. Tapping one opens the shared
 * full-screen viewer. Hidden when the title has a single poster.
 */
export function MovieDetailPostersSection({
	posters,
	title,
}: {
	posters: MovieDetailHeroSlide[];
	title: string;
}) {
	const [viewerIndex, setViewerIndex] = useState<number | null>(null);

	if (posters.length < 2) return null;

	const slides = posters.map((poster, index) => ({
		...poster,
		label:
			index === 0 ? `${title} main poster` : `${title} poster ${index + 1}`,
		srcFull: poster.srcFull ?? tmdbOriginalSize(poster.src),
		aspectRatio: POSTER_ASPECT_RATIO,
	}));

	return (
		<MovieDetailBodySection
			id={MOVIE_DETAIL_SECTION.posters}
			title="Posters"
			subtitle={`${slides.length} posters · tap one to view it full size`}
			className="pt-2 pb-2"
			contentClassName="mt-8"
		>
			<ul
				className="scrollbar-none -mx-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-2.5 py-3 [-ms-overflow-style:none] [mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)] sm:-mx-4 sm:gap-4 sm:px-4 lg:[justify-content:safe_center] [&::-webkit-scrollbar]:hidden"
				aria-label={`Posters for ${title}`}
			>
				{slides.map((slide, index) => (
					<li key={slide.key} className="shrink-0 snap-center">
						<button
							type="button"
							className="group/poster block w-32 cursor-zoom-in rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:w-40"
							aria-label={`Open ${slide.label} full screen`}
							onClick={() => setViewerIndex(index)}
						>
							<motion.span
								data-detail-image={detailImageLayoutId(
									POSTERS_LAYOUT_SCOPE,
									slide.key,
								)}
								className="relative block aspect-2/3 overflow-hidden rounded-xl bg-background transition-transform duration-200 ease-out [@media(hover:hover)]:group-hover/poster:-translate-y-1 [@media(hover:hover)]:group-hover/poster:scale-[1.02]"
							>
								<Image
									src={tmdbCorsSrc(slide.src)}
									alt={slide.label}
									fill
									sizes="(min-width: 640px) 10rem, 8rem"
									className="object-cover"
									draggable={false}
									unoptimized={isTmdbCdnUrl(slide.src)}
									crossOrigin={tmdbCrossOrigin(slide.src)}
								/>
							</motion.span>
						</button>
					</li>
				))}
			</ul>

			<DetailImageLightbox
				slides={slides}
				index={viewerIndex}
				onIndexChange={setViewerIndex}
				onClose={() => setViewerIndex(null)}
				layoutScope={POSTERS_LAYOUT_SCOPE}
				titleSlug={`${title} poster`}
				defaultAspectRatio={POSTER_ASPECT_RATIO}
				kindLabel="Poster"
			/>
		</MovieDetailBodySection>
	);
}
