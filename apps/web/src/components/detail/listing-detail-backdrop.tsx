"use client";

import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useListingDetailHeroArt } from "@/components/detail/listing-detail-hero-art";
import { isIgdbCdnUrl, isSteamCdnUrl } from "@/lib/igdb-image-url";

const BACKDROP_CROSSFADE_S = 1.6;

export type ListingDetailBackdropSlide = { key: string; src: string };

/**
 * Bottom of the hero art dissolves to transparent so the sampled tint (or the
 * card when no tint) shows through — the art melts into its own color.
 */
export const LISTING_DETAIL_BACKDROP_MASK_CLASS =
	"[mask-image:linear-gradient(180deg,#000_0%,#000_52%,rgb(0_0_0/0.55)_74%,transparent_100%)]";

/**
 * Lower scrim in the hero tint: dims the art under the title, kind line and
 * actions so light text keeps its contrast on bright art (skies, snow). It
 * thins back to transparent at the box foot: the tint layer below fades in
 * later than this var lands, and an opaque last stop showed as a hard cut.
 */
export const LISTING_DETAIL_BACKDROP_BOTTOM_SCRIM_CLASS =
	"absolute inset-0 bg-[linear-gradient(180deg,transparent_38%,color-mix(in_oklab,var(--detail-hero-tint,var(--card))_35%,transparent)_58%,color-mix(in_oklab,var(--detail-hero-tint,var(--card))_62%,transparent)_74%,color-mix(in_oklab,var(--detail-hero-tint,var(--card))_62%,transparent)_86%,transparent_100%)]";

/** Top scrim keeps the floating pills legible over bright art. */
export const LISTING_DETAIL_BACKDROP_TOP_SCRIM_CLASS =
	"absolute inset-x-0 top-0 h-32 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_50%,transparent)_0%,transparent_100%)]";

/**
 * Full-bleed film/TV/game detail hero art. Tall portrait crop on phones, wide
 * on larger screens; sits behind the floating top bar and the title lockup.
 * Several stills crossfade slowly with a soft blur — the active still comes
 * from `ListingDetailHeroArtProvider` (reduced motion keeps the first).
 */
export function ListingDetailBackdrop({
	slides,
	className,
}: {
	slides: ListingDetailBackdropSlide[];
	className?: string;
}) {
	const art = useListingDetailHeroArt();
	const index = art?.index ?? 0;
	const active = slides[index % Math.max(1, slides.length)];
	if (!active) return null;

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
						key={active.key}
						className="absolute inset-0"
						initial={{ opacity: 0, filter: "blur(12px)" }}
						animate={{ opacity: 1, filter: "blur(0px)" }}
						exit={{ opacity: 0, filter: "blur(12px)" }}
						transition={{ duration: BACKDROP_CROSSFADE_S, ease: "easeInOut" }}
					>
						<Image
							src={active.src}
							alt=""
							fill
							priority={active.key === slides[0]?.key}
							sizes="100vw"
							// IGDB art is pre-sized at 1920px; the optimizer would cap it at 1280.
							unoptimized={
								isIgdbCdnUrl(active.src) || isSteamCdnUrl(active.src)
							}
							className="object-cover object-[50%_30%]"
						/>
					</motion.div>
				</AnimatePresence>
			</div>
			<div className={LISTING_DETAIL_BACKDROP_BOTTOM_SCRIM_CLASS} />
			<div className={LISTING_DETAIL_BACKDROP_TOP_SCRIM_CLASS} />
		</div>
	);
}
