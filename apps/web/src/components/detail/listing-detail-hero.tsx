import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";
import type { ListingDetailBackdropSlide } from "@/components/detail/listing-detail-backdrop";
import { ListingDetailHeroArtDots } from "@/components/detail/listing-detail-hero-art";
import { ListingDetailTitleLockup } from "@/components/detail/listing-detail-title-lockup";
import {
	MOVIE_DETAIL_SECTION,
	MOVIE_DETAIL_SECTION_SCROLL_MARGIN_CLASS,
} from "@/lib/movie-detail-sections";

/**
 * TMDb `original` (up to 3840px) → `w1280`. The hero renders through the
 * image optimizer, whose widest output is 1280px (`deviceSizes` in
 * `next.config.ts`), so `original` only made the optimizer download and
 * shrink a multi-megabyte file before the first paint of the art.
 */
function heroBackdropSrc(src: string): string {
	return src.replace(/(image\.tmdb\.org\/t\/p\/)original\//, "$1w1280/");
}

/**
 * Backdrop stills for the hero: the main TMDb backdrop first, then a few
 * landscape stills. Deduped by source; capped so the crossfade stays calm.
 */
export function buildListingDetailBackdropSlides(
	backdropUrl: string | null,
	stills: { key: string; src: string }[] | undefined,
	max = 5,
): ListingDetailBackdropSlide[] {
	const out: ListingDetailBackdropSlide[] = [];
	const seen = new Set<string>();
	const push = (key: string, raw: string | null | undefined) => {
		if (!raw || out.length >= max) return;
		const src = heroBackdropSrc(raw);
		if (seen.has(src)) return;
		seen.add(src);
		out.push({ key, src });
	};
	push("backdrop", backdropUrl);
	for (const still of stills ?? []) push(still.key, still.src);
	return out;
}

/** Dot-joined line of short facts (kind and genres, or date and runtime). */
function ListingDetailHeroDotLine({
	bits,
	className,
}: {
	bits: string[];
	className?: string;
}) {
	if (bits.length === 0) return null;
	return (
		<p
			className={cn(
				"flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-balance",
				className,
			)}
		>
			{bits.map((bit, i) => (
				<span key={bit} className="inline-flex items-center gap-x-1.5">
					{i > 0 ? (
						<span aria-hidden className="opacity-60">
							·
						</span>
					) : null}
					{bit}
				</span>
			))}
		</p>
	);
}

/**
 * Film/TV/game Info hero: tall key art melting into a color sampled from it,
 * the title lockup centered over the art's foot, a kind · genres line, pager
 * dots for the stills, the action row, then synopsis, a facts line, the
 * ratings row, the community score, “From your circle”, and quieter extras.
 * Without art it falls back to the poster carousel (`posterMedia`).
 */
export function ListingDetailHero({
	title,
	logoUrl,
	hasBackdrop,
	posterMedia,
	notice,
	studios,
	kindBits = [],
	genres,
	actions,
	synopsis,
	metaBits,
	ratings,
	rating,
	circle,
	extras,
}: {
	title: string;
	logoUrl: string | null;
	hasBackdrop: boolean;
	posterMedia: ReactNode;
	/** Above the title art: "Not available yet" / "Coming soon" pill. */
	notice?: ReactNode;
	/** Directly under the title art: studio / creator logos. */
	studios?: ReactNode;
	/** Under the title: kind then genres, e.g. Movie · Adventure · Drama. */
	kindBits?: string[];
	/** Films and shows: genre chips in place of `kindBits`. */
	genres?: ReactNode;
	actions: ReactNode;
	synopsis: ReactNode;
	/** Facts line under the synopsis: date, runtime, rating, country, status. */
	metaBits: string[];
	/** Compact outside scores (TMDb, IGDB…) under the facts line. */
	ratings?: ReactNode;
	/** Community score laurel + engagement chips — sits above the circle. */
	rating: ReactNode;
	circle: ReactNode;
	extras: ReactNode;
}) {
	return (
		<div
			id={MOVIE_DETAIL_SECTION.about}
			className={cn(
				MOVIE_DETAIL_SECTION_SCROLL_MARGIN_CLASS,
				"mx-auto flex w-full max-w-lg flex-col items-center px-2.5 pb-6 text-center sm:max-w-xl sm:px-3 sm:pb-8 md:pb-10 lg:max-w-2xl",
				!hasBackdrop && "pt-12 sm:pt-14 md:pt-16 lg:pt-20",
			)}
			style={
				hasBackdrop
					? {
							// Lands the lockup's foot on the art's dissolving lower band, leaving
							// room for the kind line, dots and actions over the fade
							// (4rem = section top padding + top bar already above the hero).
							paddingTop:
								"max(1rem, calc(var(--detail-hero-backdrop-h) - 4rem - var(--detail-hero-lockup-lift) - var(--detail-hero-logo-h)))",
						}
					: undefined
			}
		>
			{hasBackdrop ? null : <div className="mb-7 w-full">{posterMedia}</div>}
			{/* The notice floats above the visible title art so it never shifts the title off the art's foot. */}
			<div className="flex w-full flex-col items-center">
				<ListingDetailTitleLockup
					title={title}
					logoUrl={logoUrl}
					notice={notice}
				/>
			</div>
			{studios ? (
				<div className="flex w-full flex-col items-center [&>*]:mt-2">
					{studios}
				</div>
			) : null}
			<ListingDetailHeroDotLine
				bits={kindBits}
				className="mt-3 text-foreground/80 text-sm"
			/>
			{genres ? <div className="mt-2">{genres}</div> : null}
			<ListingDetailHeroArtDots className="mt-2.5" />
			<div className="mt-5 flex w-full justify-center">{actions}</div>
			<div className="flex w-full flex-col items-center">{synopsis}</div>
			<ListingDetailHeroDotLine
				bits={metaBits}
				className="mt-4 max-w-md text-foreground/70 text-sm"
			/>
			<div className="mt-4 flex w-full flex-col items-center empty:hidden">
				{ratings}
			</div>
			<div className="mt-6 flex w-full flex-col items-center empty:hidden">
				{rating}
			</div>
			<div className="mt-8 flex w-full flex-col items-center empty:hidden">
				{circle}
			</div>
			<div className="mt-6 flex w-full flex-col items-center">{extras}</div>
		</div>
	);
}
