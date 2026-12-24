"use client";

import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ListingDetailAvailabilityPill } from "@/components/detail/listing-detail-availability-pill";
import {
	buildListingDetailBackdropSlides,
	ListingDetailHero,
} from "@/components/detail/listing-detail-hero";
import {
	LISTING_DETAIL_HERO_GEOMETRY_CLASS,
	ListingDetailAdaptiveTheme,
	ListingDetailHeroArtProvider,
	ListingDetailHeroTint,
} from "@/components/detail/listing-detail-hero-art";
import { ListingDetailHeroSynopsis } from "@/components/detail/listing-detail-hero-synopsis";
import { ListingDetailScoreRow } from "@/components/detail/listing-detail-score-row";
import { ListingHeroCardTransition } from "@/components/detail/listing-hero-view-transition";
import { GameAchievementsPanel } from "@/components/games/game-achievements-panel";
import { GameCommunityPlaySection } from "@/components/games/game-community-play-section";
import { GameDetailCommunityReviews } from "@/components/games/game-detail-community-reviews";
import { GameDetailPrimaryActions } from "@/components/games/game-detail-primary-actions";
import { GameDetailPublicLists } from "@/components/games/game-detail-public-lists";
import { GameDetailTopBar } from "@/components/games/game-detail-top-bar";
import { GameHeroClipBackdrop } from "@/components/games/game-hero-clip-backdrop";
import { GameInfoTab } from "@/components/games/game-info-tab";
import type { GameViewerLog } from "@/components/games/game-quick-log-sheet";
import {
	GameStudioMarks,
	type StudioMark,
} from "@/components/games/game-studio-marks";
import { GameWhereToBuy } from "@/components/games/game-where-to-buy";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { MovieDetailHeroMedia } from "@/components/movie/movie-detail-hero-media";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import { MovieDetailSectionNav } from "@/components/movie/movie-detail-section-nav";
import { ListingPresenceProvider } from "@/components/realtime/listing-presence-provider";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { gamePriceTeaser } from "@/lib/game-best-offer";
import {
	GAME_DETAIL_SECTION_NAV,
	type GameDetailTab,
} from "@/lib/game-detail-sections";
import { useGameAwards, useGameExtras } from "@/lib/game-extras-client";
import { pickHeroSteamVideo } from "@/lib/game-hero-clips";
import { gameHeroScores, heroGameModeLabels } from "@/lib/game-hero-facts";
import { useGameCredits, useGameMedia } from "@/lib/game-media-credits-client";
import { formatGameHours } from "@/lib/game-time-to-beat";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { igdbHeroArtUrl, igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import {
	buildHeroKindBits,
	compactHeroBits,
	formatHeroDate,
} from "@/lib/listing-detail-hero-facts";
import {
	announceMovieDetailSectionsChanged,
	MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME,
	MOVIE_DETAIL_SECTION_NAV_GUTTER_CLASS,
} from "@/lib/movie-detail-sections";
import { upcomingReleaseNotice } from "@/lib/upcoming-release-notice";
import { useListingDetailScrollReset } from "@/lib/use-listing-detail-scroll-reset";

export type GameDetailPayload = {
	igdbId: number;
	title: string;
	/** Set when the game is on Steam — enables the Achievements tab. */
	steamAppId?: number | null;
	/** Steam's transparent title logo, when the game has one. */
	titleLogoUrl?: string | null;
	year: number | null;
	coverUrl: string | null;
	about: {
		summary: string | null;
		developer: string | null;
		publisher: string | null;
		releaseDate: string | null;
		platforms: string[];
		platformLogos?: { name: string; logoUrl: string }[];
		genres?: string[];
		studios?: { id?: number; name: string; logoUrl: string | null }[];
		timeToBeat?: {
			mainStory?: number;
			mainAndExtras?: number;
			completionist?: number;
		};
		screenshots?: string[];
		trailerUrl?: string | null;
	};
	whereToPlay: {
		storeNames: string[];
		priceText: string | null;
		discountPercent: number | null;
		needsStoreRegion: boolean;
	};
	whereToBuy?: {
		offers: {
			id: string;
			storeName: string;
			logoUrl: string | null;
			priceText: string | null;
			savingsPercent: number | null;
			href: string | null;
			couponCode?: string | null;
			source?: "itad" | "ggdeals";
		}[];
	};
	community: {
		averageRating: number | null;
		ratingsCount: number;
		/** Public logs only. */
		playersCount?: number;
		statusCounts?: { playing: number; finished: number; dropped: number };
		averageHours?: number | null;
	};
	details: {
		requirements: { minimum?: string; recommended?: string } | null;
		requirementsByPlatform?: Partial<
			Record<
				"windows" | "mac" | "linux",
				{ minimum?: string; recommended?: string }
			>
		> | null;
		dlc: string[];
		achievements: {
			name: string;
			description: string;
			icon: string;
		}[];
	};
	attribution: string;
	viewerLog?: GameViewerLog | null;
	viewerWishlist?: boolean;
};

function formatGameReleaseDate(iso: string): string | null {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return null;
	return new Intl.DateTimeFormat("en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
		timeZone: "UTC",
	}).format(date);
}

function studioMarksForHero(game: GameDetailPayload): StudioMark[] {
	const stored = game.about.studios ?? [];
	if (stored.length > 0) return stored.slice(0, 2);
	const names: string[] = [];
	for (const name of [game.about.publisher, game.about.developer]) {
		const trimmed = name?.trim();
		if (!trimmed || names.some((entry) => entry === trimmed)) continue;
		names.push(trimmed);
	}
	return names.slice(0, 2).map((name) => ({ name, logoUrl: null }));
}

function gameDetailTabHref(tab: GameDetailTab): string {
	const url = new URL(window.location.href);
	if (tab === "about") url.searchParams.delete("tab");
	else url.searchParams.set("tab", tab);
	return `${url.pathname}${url.search}`;
}

/**
 * Game detail uses the film shell: full-bleed screenshot backdrop with the
 * floating top bar and live count, then the same hero stack as film/TV
 * (title, actions, synopsis, meta, community score, circle, studios).
 */
export function GamesDetailView({
	game,
	publicLists = [],
	circle = null,
	initialTab = "about",
}: {
	game: GameDetailPayload;
	publicLists?: MovieListForPageTab[];
	/** Server-rendered “From your circle” stack (followed patrons who logged it). */
	circle?: ReactNode;
	/** From `?tab=`, so a tab can be linked and survives a refresh. */
	initialTab?: GameDetailTab;
}) {
	const [tab, setTab] = useState<GameDetailTab>(initialTab);
	const [linkedTab, setLinkedTab] = useState(initialTab);
	// A new link to the same game (kept alive by the router) wins over the old tab.
	if (linkedTab !== initialTab) {
		setLinkedTab(initialTab);
		setTab(initialTab);
	}
	const heroRef = useRef<HTMLDivElement>(null);
	const extras = useGameExtras(game.igdbId);
	const loadedExtras = extras.status === "ready" ? extras.data : null;
	const awards = useGameAwards(game.igdbId);
	const media = useGameMedia(game.igdbId);
	const credits = useGameCredits(game.igdbId);
	const heroClips = media.status === "ready" ? media.data.clips : [];
	// No gameplay clips: the Steam trailer can still move behind the stills.
	const heroTrailer =
		media.status === "ready" && heroClips.length === 0
			? pickHeroSteamVideo(media.data)
			: null;
	useListingDetailScrollReset({ listingId: game.igdbId, view: tab });

	const releaseLabel = game.about.releaseDate
		? formatGameReleaseDate(game.about.releaseDate)
		: null;
	const changeTab = (next: GameDetailTab) => {
		setTab(next);
		// Replaces the entry: Back leaves the game instead of walking its tabs.
		window.history.replaceState(null, "", gameDetailTabHref(next));
	};
	const priceTeaser = gamePriceTeaser(game.whereToBuy?.offers ?? []);
	const loadedSections = [media, credits, extras, awards]
		.map((resource) => resource.status)
		.join(",");
	// The section menu lists late sections once they are on the page.
	useEffect(() => {
		if (loadedSections && tab === "about") announceMovieDetailSectionsChanged();
	}, [loadedSections, tab]);
	const studios = studioMarksForHero(game);
	const stills = (game.about.screenshots ?? []).map((src, index) => ({
		key: `shot-${index}`,
		src: igdbHeroArtUrl(src),
		label: `${game.title} screenshot ${index + 1}`,
	}));
	const hours = game.about.timeToBeat;
	const posterUrl = game.coverUrl ? igdbHeroArtUrl(game.coverUrl) : null;

	const backdropSlides = buildListingDetailBackdropSlides(null, stills);
	// Theme colors follow the cover; the first still stands in when there is none.
	const themeImageUrl = posterUrl ?? backdropSlides[0]?.src ?? null;
	const hasBackdrop = tab === "about" && backdropSlides.length > 0;
	const kindBits = buildHeroKindBits("Game", game.about.genres);
	const mainStory = hours?.mainStory ?? hours?.mainAndExtras;
	const metaBits = compactHeroBits([
		formatHeroDate(game.about.releaseDate) ?? releaseLabel,
		mainStory != null ? `${formatGameHours(mainStory)} to beat` : null,
		// How it plays, not where: platforms already have their own row on About.
		...heroGameModeLabels(loadedExtras?.modes ?? []),
	]);
	const heroScores = gameHeroScores(loadedExtras);
	const comingSoon = upcomingReleaseNotice({
		releaseDate: game.about.releaseDate,
		verb: "Releases",
	});
	// Clips (when they play) and stills share one index so the dots follow the art.
	// A playing trailer covers the stills, so they hold on the first one (no moving dots).
	const heroArtCount =
		heroClips.length > 0
			? heroClips.length
			: heroTrailer
				? Math.min(backdropSlides.length, 1)
				: backdropSlides.length;

	return (
		<ListingDetailHeroArtProvider slideCount={heroArtCount}>
			<div className="flex min-h-0 flex-1 flex-col bg-background">
				<ListingDetailAdaptiveTheme imageUrl={themeImageUrl} />
				{tab === "about" ? (
					<MovieDetailSectionNav sections={GAME_DETAIL_SECTION_NAV} />
				) : null}
				<ListingHeroCardTransition kind="game" id={game.igdbId}>
					<section
						className={cn(
							HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
							"relative flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-visible px-6 pt-6",
							LISTING_DETAIL_HERO_GEOMETRY_CLASS,
						)}
					>
						{hasBackdrop ? (
							<>
								<ListingDetailHeroTint
									imageUrl={themeImageUrl}
									endRef={heroRef}
								/>
								<GameHeroClipBackdrop
									clips={heroClips}
									trailer={heroTrailer}
									fallbackSlides={backdropSlides}
								/>
							</>
						) : null}
						<GameDetailTopBar
							title={game.title}
							tab={tab}
							onTabChange={changeTab}
							showAchievements={game.steamAppId != null}
						/>
						<ListingPresenceProvider
							className="top-6 left-6 z-[11]"
							listingKind="game"
							listingId={game.igdbId}
						/>
						<article
							className={cn(
								"relative z-10 flex min-h-0 flex-1 flex-col",
								tab === "about" && MOVIE_DETAIL_SECTION_NAV_GUTTER_CLASS,
							)}
						>
							<div ref={heroRef}>
								{tab === "about" ? (
									<ListingDetailHero
										title={game.title}
										logoUrl={game.titleLogoUrl ?? null}
										hasBackdrop={hasBackdrop}
										posterMedia={
											<MovieDetailHeroMedia
												title={game.title}
												posterUrl={posterUrl}
												backdropUrl={null}
											/>
										}
										actions={
											<GameDetailPrimaryActions
												gameId={game.igdbId}
												title={game.title}
												coverUrl={game.coverUrl}
												platforms={game.about.platforms}
												averageRating={game.community.averageRating}
												viewerLog={game.viewerLog ?? null}
												viewerWishlist={game.viewerWishlist ?? false}
												trailerUrl={game.about.trailerUrl}
											/>
										}
										synopsis={
											<ListingDetailHeroSynopsis
												title={game.title}
												overview={game.about.summary}
												posterUrl={posterUrl}
												kindLabel="Game"
											/>
										}
										notice={
											comingSoon ? (
												<ListingDetailAvailabilityPill
													label={comingSoon.lead}
													when={comingSoon.when}
												/>
											) : null
										}
										studios={
											studios.length > 0 ? (
												<GameStudioMarks marks={studios} />
											) : null
										}
										kindBits={kindBits}
										metaBits={metaBits}
										ratings={<ListingDetailScoreRow scores={heroScores} />}
										rating={
											<MovieDetailCommunityRatingHero
												variant="compact"
												communityAverage={game.community.averageRating}
												communityRatingsCount={game.community.ratingsCount}
											/>
										}
										circle={circle}
										extras={
											priceTeaser ? (
												<DetailMotionButton
													type="button"
													onClick={() => changeTab("buy")}
													className={cn(
														"inline-flex h-10 items-center gap-1.5 rounded-full bg-background px-4 font-medium text-foreground text-sm tabular-nums",
														"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
														DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
													)}
												>
													{priceTeaser}
													<ChevronRightGlyph18
														className="size-3.5"
														aria-hidden
													/>
												</DetailMotionButton>
											) : null
										}
									/>
								) : null}
							</div>

							<div className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}>
								{tab === "about" ? (
									<GameInfoTab
										game={game}
										media={media}
										credits={credits}
										extras={extras}
										awards={awards}
									/>
								) : null}
								{tab === "buy" ? (
									<GameWhereToBuy
										offers={game.whereToBuy?.offers ?? []}
										needsStoreRegion={game.whereToPlay.needsStoreRegion}
										coverUrl={
											game.coverUrl ? igdbPosterDisplayUrl(game.coverUrl) : null
										}
									/>
								) : null}
								{tab === "community" ? (
									<div className="flex flex-col gap-10">
										<GameCommunityPlaySection community={game.community} />
										<GameDetailCommunityReviews
											gameId={game.igdbId}
											gameTitle={game.title}
											coverUrl={game.coverUrl}
											averageRating={game.community.averageRating}
										/>
										<GameDetailPublicLists lists={publicLists} />
									</div>
								) : null}
								{tab === "achievements" ? (
									<GameAchievementsPanel gameId={game.igdbId} />
								) : null}
							</div>
						</article>
						<p className="pb-4 text-center text-muted-foreground text-xs">
							{game.attribution}
						</p>
					</section>
				</ListingHeroCardTransition>
			</div>
		</ListingDetailHeroArtProvider>
	);
}
