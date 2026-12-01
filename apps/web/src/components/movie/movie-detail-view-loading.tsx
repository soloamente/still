"use client";

// Client module so the hero geometry / mask class strings can be shared with the
// (client) hero components — a server import of them would be a client reference.
import { Skeleton } from "@still/ui/components/skeleton";
import { cn } from "@still/ui/lib/utils";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { LISTING_DETAIL_BACKDROP_MASK_CLASS } from "@/components/detail/listing-detail-backdrop";
import { LISTING_DETAIL_HERO_GEOMETRY_CLASS } from "@/components/detail/listing-detail-hero-art";
import { ListingHeroLoadingArt } from "@/components/detail/listing-hero-view-transition";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import {
	MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME,
	MOVIE_DETAIL_SECTION_SCROLL_MARGIN_CLASS,
} from "@/lib/movie-detail-sections";

/** Stable keys for cast-arc placeholder cards (not list data). */
const CAST_ARC_CARD_KEYS = ["a", "b", "c", "d", "e", "f", "g"] as const;

/** Stable keys for related-title poster placeholders. */
const RELATED_POSTER_KEYS = ["a", "b", "c", "d", "e", "f"] as const;

/** In-card film/TV header — tab track and Share. Presence covers the empty left cell. */
function MovieDetailTopBarFallback() {
	return (
		<header className="w-full">
			<div
				className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2"
				aria-hidden
			>
				<div />
				<div className="flex shrink-0 gap-1 rounded-full bg-background p-1">
					<Skeleton className="h-10 w-16 rounded-full bg-card/80" />
					<Skeleton className="h-10 w-22 rounded-full bg-card/50" />
					<Skeleton className="h-10 w-24 rounded-full bg-card/50" />
					<Skeleton className="h-10 w-16 rounded-full bg-card/50" />
				</div>
				<Skeleton className="ml-auto h-10 w-[min(100%,5.5rem)] rounded-full bg-background" />
			</div>
		</header>
	);
}

/** Same top offset `ListingDetailHero` uses with a backdrop: lockup lands on the art's foot. */
const HERO_OVER_ART_PADDING_TOP =
	"max(1rem, calc(var(--detail-hero-backdrop-h) - 4rem - var(--detail-hero-lockup-lift) - var(--detail-hero-logo-h)))";

const HERO_DOT_KEYS = ["a", "b", "c", "d", "e"] as const;

/**
 * Full-bleed art band behind the skeleton — the same box `ListingDetailBackdrop`
 * fills, so the real hero swaps in without a jump.
 */
function MovieDetailBackdropFallback() {
	return (
		<div
			aria-hidden
			className="pointer-events-none absolute inset-x-0 top-0 z-0 h-(--detail-hero-backdrop-h) overflow-hidden rounded-t-[inherit]"
		>
			<div
				className={cn(
					"absolute inset-0 bg-muted/25",
					LISTING_DETAIL_BACKDROP_MASK_CLASS,
				)}
			/>
		</div>
	);
}

/**
 * Hero skeleton matching `ListingDetailHero` over art: title lockup at the
 * art's foot, kind line, pager dots, action pills, then synopsis lines.
 */
export function MovieDetailHeroFallback() {
	return (
		<div
			className={cn(
				MOVIE_DETAIL_SECTION_SCROLL_MARGIN_CLASS,
				"mx-auto flex w-full max-w-lg flex-col items-center px-2.5 pb-6 text-center sm:max-w-xl sm:px-3 sm:pb-8 md:pb-10 lg:max-w-2xl",
			)}
			style={{ paddingTop: HERO_OVER_ART_PADDING_TOP }}
			aria-hidden
		>
			<div className="flex h-(--detail-hero-logo-h) w-full items-end justify-center">
				<Skeleton className="h-3/5 w-[min(100%,24rem)] rounded-2xl bg-foreground/10" />
			</div>
			<Skeleton className="mt-3 h-4 w-44 rounded-full bg-foreground/10" />
			<div className="mt-2.5 flex items-center gap-1.5">
				{HERO_DOT_KEYS.map((key, index) => (
					<Skeleton
						key={key}
						className={cn(
							"h-1.5 rounded-full bg-foreground/15",
							index === 0 ? "w-5" : "w-1.5",
						)}
					/>
				))}
			</div>
			<div className="mt-5 flex items-center justify-center gap-2">
				<Skeleton className="h-10 w-30 rounded-full bg-background/80" />
				<Skeleton className="h-10 w-36 rounded-full bg-foreground/20" />
				<Skeleton className="size-10 rounded-full bg-background/80" />
			</div>
			<Skeleton className="mt-5 h-4 w-full max-w-md rounded-md bg-muted/35" />
			<Skeleton className="mt-2 h-4 w-[min(100%,20rem)] rounded-md bg-muted/30" />
			<Skeleton className="mt-2 h-4 w-[min(100%,14rem)] rounded-md bg-muted/25" />
			<Skeleton className="mt-4 h-3 w-[min(100%,18rem)] rounded-full bg-muted/30" />
		</div>
	);
}

/** About or Community tab body placeholders while RSC streams. */
export function MovieDetailAboutBodyFallback({
	ariaLabel = "Loading film details",
	variant = "about",
}: {
	ariaLabel?: string;
	variant?: "about" | "community";
}) {
	return (
		<div
			role="status"
			className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}
			aria-busy="true"
			aria-label={ariaLabel}
		>
			<div className="space-y-8">
				{variant === "about" ? (
					<div className="flex flex-col items-center gap-8 pt-2 pb-4 sm:pb-6">
						<Skeleton className="h-3 w-24 rounded-full bg-muted/40" />
						<div className="flex w-full max-w-4xl items-end justify-center gap-2 sm:gap-3">
							{CAST_ARC_CARD_KEYS.map((key, index) => (
								<Skeleton
									key={key}
									className="aspect-2/3 w-[min(18vw,4.5rem)] rounded-2xl bg-muted/35 sm:w-[min(14vw,5.5rem)]"
									style={{
										marginBottom:
											index === 3
												? "1.75rem"
												: index === 2 || index === 4
													? "0.75rem"
													: 0,
									}}
								/>
							))}
						</div>
					</div>
				) : (
					// Stacked Community: compact score → review rail → lists (no legacy tablist / related).
					<>
						<div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 pt-2">
							<div className="flex items-center justify-center gap-2">
								<Skeleton className="h-10 w-8 rounded-md bg-muted/30" />
								<Skeleton className="h-8 w-14 rounded-lg bg-muted/40" />
								<Skeleton className="h-10 w-8 rounded-md bg-muted/30" />
							</div>
							<Skeleton className="h-3 w-28 rounded-full bg-muted/30" />
							<div className="mt-1 flex flex-wrap justify-center gap-2">
								<Skeleton className="h-8 w-20 rounded-full bg-background/80" />
								<Skeleton className="h-8 w-16 rounded-full bg-background/70" />
								<Skeleton className="h-8 w-22 rounded-full bg-background/70" />
							</div>
						</div>

						<div className="space-y-3 pt-2">
							<Skeleton className="mx-auto h-3 w-16 rounded-full bg-muted/35" />
							<Skeleton className="mx-auto h-[min(22rem,50vh)] w-full max-w-xl rounded-2xl bg-background/80" />
							<div className="mx-auto flex items-center justify-center gap-3">
								<Skeleton className="size-11 rounded-full bg-background/70" />
								<div className="flex gap-1.5">
									{RELATED_POSTER_KEYS.slice(0, 4).map((key) => (
										<Skeleton
											key={key}
											className="size-2.5 rounded-full bg-muted/40"
										/>
									))}
								</div>
								<Skeleton className="size-11 rounded-full bg-background/70" />
							</div>
						</div>

						<div className="space-y-3 pt-2">
							<Skeleton className="mx-auto h-3 w-12 rounded-full bg-muted/35" />
							<div className="grid gap-4 sm:grid-cols-2">
								<Skeleton className="h-28 w-full rounded-[1.75rem] bg-background/80" />
								<Skeleton className="h-28 w-full rounded-[1.75rem] bg-background/70" />
							</div>
						</div>
					</>
				)}
			</div>
		</div>
	);
}

/** Route-level skeleton for `/movies/[id]` and `/tv/[id]`. */
export function MovieDetailViewLoading() {
	return (
		<div className="flex flex-1 flex-col bg-background">
			<LobbyStickyChromeFallback />
			<section
				className={cn(
					HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
					"relative flex-1 overflow-x-clip overflow-y-visible px-6 pt-6",
					LISTING_DETAIL_HERO_GEOMETRY_CLASS,
				)}
			>
				<MovieDetailBackdropFallback />
				{/* Clicked poster's stand-in for the poster → hero view transition. */}
				<ListingHeroLoadingArt />
				<div className="relative z-10">
					<MovieDetailTopBarFallback />
				</div>
				<article className="relative z-10 flex flex-1 flex-col">
					<MovieDetailHeroFallback />
					<MovieDetailAboutBodyFallback />
				</article>
			</section>
		</div>
	);
}
