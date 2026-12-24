"use client";

import { cn } from "@still/ui/lib/utils";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import {
	ListingDetailBackdrop,
	type ListingDetailBackdropSlide,
} from "@/components/detail/listing-detail-backdrop";
import {
	LISTING_DETAIL_HERO_GEOMETRY_CLASS,
	ListingDetailAdaptiveTheme,
	ListingDetailHeroArtProvider,
	ListingDetailHeroTint,
} from "@/components/detail/listing-detail-hero-art";
import { ListingHeroCardTransition } from "@/components/detail/listing-hero-view-transition";
import { LobbyNavigationProvider } from "@/components/lobby/lobby-navigation-provider";
import { MovieDetailSectionNav } from "@/components/movie/movie-detail-section-nav";
import { MovieDetailStreaming } from "@/components/movie/movie-detail-streaming";
import { MovieDetailTopBar } from "@/components/movie/movie-detail-top-bar";
import { ListingPresenceProvider } from "@/components/realtime/listing-presence-provider";
import { MovieReviewDeepLinkOpener } from "@/components/review/movie-review-deep-link-opener";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import type { MovieDetailSectionNavItem } from "@/lib/movie-detail-sections";
import {
	MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME,
	MOVIE_DETAIL_SECTION_NAV_GUTTER_CLASS,
} from "@/lib/movie-detail-sections";
import {
	type MovieDetailListingKind,
	type MovieDetailView,
	parseMovieDetailTvQuoteEpisode,
	parseMovieDetailViewFromSearchParams,
} from "@/lib/movie-detail-view";
import type { MovieWatchProvidersViewModel } from "@/lib/movie-watch-providers";
import { useListingDetailScrollReset } from "@/lib/use-listing-detail-scroll-reset";

/**
 * Client shell for film/TV detail — instant tab switches without freezing sticky
 * chrome; About/Community stream in via RSC Suspense siblings from the page.
 */
export function MovieDetailViewShell({
	initialView,
	basePath,
	movieId,
	title,
	listingKind = "movie",
	sectionNavItems,
	hero,
	backdropSlides = [],
	posterUrl = null,
	watchProviders,
	theatricalOnly = false,
	catalogWatchRegion = null,
	about,
	community,
	quotes,
	stickyChrome,
}: {
	initialView: MovieDetailView;
	basePath: string;
	movieId: number;
	title: string;
	listingKind?: MovieDetailListingKind;
	sectionNavItems: MovieDetailSectionNavItem[];
	hero: ReactNode;
	/** Info-tab hero backdrop stills; empty → no backdrop (poster hero). */
	backdropSlides?: ListingDetailBackdropSlide[];
	/** Title poster: the page's theme colors are sampled from it (first still when missing). */
	posterUrl?: string | null;
	watchProviders: MovieWatchProvidersViewModel;
	/** Empty Streaming tab — cinema-only message when no at-home providers. */
	theatricalOnly?: boolean;
	/** Patron catalogue watch region ISO2 for Streaming pin; null when unset / All. */
	catalogWatchRegion?: string | null;
	about: ReactNode;
	community: ReactNode;
	quotes: ReactNode;
	/** Home lobby header. The page passes a server slot; it stays above the card. */
	stickyChrome?: ReactNode;
}) {
	return (
		<LobbyNavigationProvider>
			<MovieDetailViewShellBody
				initialView={initialView}
				basePath={basePath}
				movieId={movieId}
				title={title}
				listingKind={listingKind}
				sectionNavItems={sectionNavItems}
				hero={hero}
				backdropSlides={backdropSlides}
				posterUrl={posterUrl}
				watchProviders={watchProviders}
				theatricalOnly={theatricalOnly}
				catalogWatchRegion={catalogWatchRegion}
				about={about}
				community={community}
				quotes={quotes}
				stickyChrome={stickyChrome}
			/>
		</LobbyNavigationProvider>
	);
}

function MovieDetailViewShellBody({
	initialView,
	basePath,
	movieId,
	title,
	listingKind,
	sectionNavItems,
	hero,
	backdropSlides,
	posterUrl,
	watchProviders,
	theatricalOnly,
	catalogWatchRegion,
	about,
	community,
	quotes,
	stickyChrome,
}: {
	initialView: MovieDetailView;
	basePath: string;
	movieId: number;
	title: string;
	listingKind: MovieDetailListingKind;
	sectionNavItems: MovieDetailSectionNavItem[];
	hero: ReactNode;
	backdropSlides: ListingDetailBackdropSlide[];
	posterUrl: string | null;
	watchProviders: MovieWatchProvidersViewModel;
	theatricalOnly: boolean;
	catalogWatchRegion: string | null;
	about: ReactNode;
	community: ReactNode;
	quotes: ReactNode;
	stickyChrome?: ReactNode;
}) {
	const searchParams = useSearchParams();
	const urlView = parseMovieDetailViewFromSearchParams({
		view: searchParams.get("view") ?? initialView,
		tab: searchParams.get("tab"),
	});
	const tvQuoteEpisode = parseMovieDetailTvQuoteEpisode({
		season: searchParams.get("season"),
		episode: searchParams.get("episode"),
	});
	const [view, setView] = useState<MovieDetailView>(urlView);

	useEffect(() => {
		setView(urlView);
	}, [urlView]);

	// Forward entry + tab switches always start at the document top (Lenis-aware).
	useListingDetailScrollReset({ listingId: movieId, view });

	const showSectionNav = view === "about" && sectionNavItems.length >= 2;
	const showBackdrop = view === "about" && backdropSlides.length > 0;
	const heroRef = useRef<HTMLDivElement>(null);
	// Theme colors follow the poster; the first still stands in when there is none.
	const themeImageUrl = posterUrl?.trim() || backdropSlides[0]?.src || null;

	return (
		<ListingDetailHeroArtProvider slideCount={backdropSlides.length}>
			<div className="flex min-h-0 flex-1 flex-col bg-background">
				<MovieReviewDeepLinkOpener />
				<ListingDetailAdaptiveTheme imageUrl={themeImageUrl} />
				{stickyChrome}
				{showSectionNav ? (
					<MovieDetailSectionNav sections={sectionNavItems} />
				) : null}

				<ListingHeroCardTransition kind={listingKind} id={movieId}>
					<section
						className={cn(
							HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
							// A little more than the lobby's 1rem so the back and Share pills clear the corner.
							"relative flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-visible px-6 pt-6",
							LISTING_DETAIL_HERO_GEOMETRY_CLASS,
						)}
					>
						{showBackdrop ? (
							<>
								<ListingDetailHeroTint
									imageUrl={themeImageUrl}
									endRef={heroRef}
								/>
								<ListingDetailBackdrop slides={backdropSlides} />
							</>
						) : null}
						<MovieDetailTopBar
							movieId={movieId}
							title={title}
							view={view}
							detailBasePath={basePath}
							listingKind={listingKind}
							tvQuoteEpisode={tvQuoteEpisode}
							onViewChange={setView}
							overArt={showBackdrop}
						/>
						<ListingPresenceProvider
							className="top-6 left-6 z-[11]"
							listingKind={listingKind}
							listingId={movieId}
						/>
						<article
							className={cn(
								"relative z-10 flex min-h-0 flex-1 flex-col",
								showSectionNav && MOVIE_DETAIL_SECTION_NAV_GUTTER_CLASS,
							)}
						>
							{/* Stable keyed slots — RSC Suspense panels must not be conditional direct
					    siblings in the article array (Turbopack key warning). */}
							<div key="movie-detail-tab-hero" ref={heroRef}>
								{view === "about" ? hero : null}
							</div>

							<div key="movie-detail-tab-streaming">
								{view === "streaming" ? (
									<div className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}>
										<MovieDetailStreaming
											listingKind={listingKind}
											tmdbId={movieId}
											watchProviders={watchProviders}
											theatricalOnly={theatricalOnly}
											catalogWatchRegion={catalogWatchRegion}
										/>
									</div>
								) : null}
							</div>

							<div key="movie-detail-tab-about">
								{view === "about" ? about : null}
							</div>

							<div key="movie-detail-tab-community">
								{view === "community" ? community : null}
							</div>

							<div key="movie-detail-tab-quotes">
								{view === "quotes" ? quotes : null}
							</div>
						</article>
					</section>
				</ListingHeroCardTransition>
			</div>
		</ListingDetailHeroArtProvider>
	);
}
