"use client";

import { StatStrip } from "@still/ui/components/stat-strip";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { type ReactNode, useRef, useState } from "react";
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
import {
	type ListingDetailScore,
	ListingDetailScoreRow,
} from "@/components/detail/listing-detail-score-row";
import { GameAchievementsPanel } from "@/components/games/game-achievements-panel";
import { GameCastArc } from "@/components/games/game-cast-arc";
import { GameDetailCommunityReviews } from "@/components/games/game-detail-community-reviews";
import { GameDetailPrimaryActions } from "@/components/games/game-detail-primary-actions";
import { GameDetailPublicLists } from "@/components/games/game-detail-public-lists";
import {
	type GameDetailTab,
	GameDetailTopBar,
} from "@/components/games/game-detail-top-bar";
import { GameFriendsSection } from "@/components/games/game-friends-section";
import { GameHeroClipBackdrop } from "@/components/games/game-hero-clip-backdrop";
import {
	GameAwardsSection,
	GameCriticsSection,
	GameModesSection,
	GameRelatedSection,
	GameSeriesSection,
} from "@/components/games/game-info-extras";
import { GameMediaFrame } from "@/components/games/game-media-frame";
import type { GameViewerLog } from "@/components/games/game-quick-log-sheet";
import { GameStudioSheet } from "@/components/games/game-studio-sheet";
import { GameSystemRequirements } from "@/components/games/game-system-requirements";
import { GameWhereToBuy } from "@/components/games/game-where-to-buy";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { MovieDetailHeroMedia } from "@/components/movie/movie-detail-hero-media";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import { ListingPresenceProvider } from "@/components/realtime/listing-presence-provider";
import { type GameDetailExtras, useGameExtras } from "@/lib/game-extras-client";
import {
	type GameCredits,
	type GameMedia,
	type GameResource,
	useGameCredits,
	useGameMedia,
} from "@/lib/game-media-credits-client";
import { gamePlatformDisplayNames } from "@/lib/game-platform-labels";
import { platformLogoDevMarks } from "@/lib/game-platform-logo-dev";
import { buildGameStats } from "@/lib/game-stat-strip";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import {
	buildHeroKindBits,
	compactHeroBits,
	formatHeroDate,
} from "@/lib/listing-detail-hero-facts";
import { logoDevCompanyNameLogoUrl } from "@/lib/logo-dev-company-logo-url";
import { MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME } from "@/lib/movie-detail-sections";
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
		}[];
	};
	community: {
		averageRating: number | null;
		ratingsCount: number;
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

function formatHours(hours: number): string {
	return Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1)} h`;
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

type StudioMark = { id?: number; name: string; logoUrl: string | null };

function StudioLogo({ mark }: { mark: StudioMark }) {
	const src =
		mark.logoUrl ??
		logoDevCompanyNameLogoUrl(mark.name, {
			width: 240,
			height: 72,
			format: "png",
			theme: "dark",
			retina: true,
		});
	if (!src) {
		return <span className="text-muted-foreground text-sm">{mark.name}</span>;
	}
	return (
		<Image
			src={src}
			alt={mark.name}
			width={144}
			height={36}
			unoptimized
			className="h-9 w-auto max-w-36 object-contain"
		/>
	);
}

/**
 * Studio wordmarks under the title. A studio with an IGDB id opens a sheet of
 * its games — the cast & crew filmography pattern from film pages.
 */
function GameStudioMarks({
	marks,
	currentGameId,
}: {
	marks: readonly StudioMark[];
	currentGameId: number;
}) {
	const [openStudio, setOpenStudio] = useState<{
		id: number;
		name: string;
	} | null>(null);
	return (
		<>
			<div className="mt-4 flex flex-wrap items-center justify-center gap-2">
				{marks.map((mark) =>
					mark.id != null ? (
						<button
							key={mark.name}
							type="button"
							onClick={() =>
								setOpenStudio({ id: mark.id as number, name: mark.name })
							}
							aria-label={`Games by ${mark.name}`}
							className="rounded-2xl px-3 py-2 transition-colors [@media(hover:hover)]:hover:bg-background/60"
						>
							<StudioLogo mark={mark} />
						</button>
					) : (
						<span key={mark.name} className="px-3 py-2">
							<StudioLogo mark={mark} />
						</span>
					),
				)}
			</div>
			<GameStudioSheet
				studio={openStudio}
				currentGameId={currentGameId}
				onClose={() => setOpenStudio(null)}
			/>
		</>
	);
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
}: {
	game: GameDetailPayload;
	publicLists?: MovieListForPageTab[];
	/** Server-rendered “From your circle” stack (followed patrons who logged it). */
	circle?: ReactNode;
}) {
	const [tab, setTab] = useState<GameDetailTab>("about");
	const heroRef = useRef<HTMLDivElement>(null);
	const extras = useGameExtras(game.igdbId);
	const media = useGameMedia(game.igdbId);
	const credits = useGameCredits(game.igdbId);
	const heroClips = media.status === "ready" ? media.data.clips : [];
	useListingDetailScrollReset({ listingId: game.igdbId, view: tab });

	const platformLabels = gamePlatformDisplayNames(
		(game.about.platformLogos ?? []).map((entry) => entry.name),
		game.about.platforms,
	);
	const releaseLabel = game.about.releaseDate
		? formatGameReleaseDate(game.about.releaseDate)
		: null;
	const studios = studioMarksForHero(game);
	const stills = (game.about.screenshots ?? []).map((src, index) => ({
		key: `shot-${index}`,
		src,
		label: `${game.title} screenshot ${index + 1}`,
	}));
	const hours = game.about.timeToBeat;
	const hourStats = [
		hours?.mainStory != null
			? { label: "Main story", value: formatHours(hours.mainStory) }
			: null,
		hours?.mainAndExtras != null
			? { label: "Main and extras", value: formatHours(hours.mainAndExtras) }
			: null,
		hours?.completionist != null
			? { label: "Completionist", value: formatHours(hours.completionist) }
			: null,
	].filter((stat): stat is { label: string; value: string } => stat != null);
	const posterUrl = game.coverUrl ? igdbPosterDisplayUrl(game.coverUrl) : null;

	const backdropSlides = buildListingDetailBackdropSlides(null, stills);
	const hasBackdrop = tab === "about" && backdropSlides.length > 0;
	const kindBits = buildHeroKindBits("Game", game.about.genres);
	const mainStory = hours?.mainStory ?? hours?.mainAndExtras;
	const metaBits = compactHeroBits([
		formatHeroDate(game.about.releaseDate) ?? releaseLabel,
		mainStory != null ? `${formatHours(mainStory)} to beat` : null,
		...platformLabels.slice(0, 3),
	]);
	const heroScores = gameHeroScores(extras);
	// Clips (when they play) and stills share one index so the dots follow the art.
	const heroArtCount =
		heroClips.length > 0 ? heroClips.length : backdropSlides.length;

	return (
		<ListingDetailHeroArtProvider slideCount={heroArtCount}>
			<div className="flex min-h-0 flex-1 flex-col bg-background">
				<ListingDetailAdaptiveTheme
					imageUrl={backdropSlides[0]?.src ?? posterUrl}
				/>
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
								imageUrl={backdropSlides[0]?.src ?? posterUrl}
								endRef={heroRef}
							/>
							<GameHeroClipBackdrop
								clips={heroClips}
								fallbackSlides={backdropSlides}
							/>
						</>
					) : null}
					<GameDetailTopBar
						title={game.title}
						tab={tab}
						onTabChange={setTab}
						showAchievements={game.steamAppId != null}
					/>
					<ListingPresenceProvider
						className="top-6 left-6 z-[11]"
						listingKind="game"
						listingId={game.igdbId}
					/>
					<article className="relative z-10 flex min-h-0 flex-1 flex-col">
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
										/>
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
										studios.length > 0 ? (
											<GameStudioMarks
												marks={studios}
												currentGameId={game.igdbId}
											/>
										) : null
									}
								/>
							) : null}
						</div>

						<div className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}>
							{renderGameTab({
								tab,
								game,
								publicLists,
								media,
								credits,
								hourStats,
								platformLabels,
								extras,
							})}
						</div>
					</article>
					<p className="pb-4 text-center text-muted-foreground text-xs">
						{game.attribution}
					</p>
				</section>
			</div>
		</ListingDetailHeroArtProvider>
	);
}

/** Outside scores for the hero row, in the order the references show them. */
function gameHeroScores(extras: GameDetailExtras | null): ListingDetailScore[] {
	const critics = extras?.critics;
	if (!critics) return [];
	const scores: ListingDetailScore[] = [];
	if (critics.metacritic)
		scores.push({
			label: "Metacritic",
			value: String(Math.round(critics.metacritic.score)),
			scale: "/100",
		});
	if (critics.critics)
		scores.push({
			label: "Critics",
			value: `${Math.round(critics.critics.score)}%`,
		});
	if (critics.players)
		scores.push({
			label: "Players",
			value: `${Math.round(critics.players.score)}%`,
		});
	if (critics.steam)
		scores.push({
			label: "Steam",
			value: `${Math.round(critics.steam.positivePercent)}%`,
		});
	return scores;
}

function renderGameTab({
	tab,
	game,
	publicLists,
	media,
	credits,
	hourStats,
	platformLabels,
	extras,
}: {
	tab: GameDetailTab;
	game: GameDetailPayload;
	publicLists: MovieListForPageTab[];
	media: GameResource<GameMedia>;
	credits: GameResource<GameCredits>;
	hourStats: { label: string; value: string }[];
	platformLabels: string[];
	/** IGDB / Steam / Wikidata extras — null while loading. */
	extras: GameDetailExtras | null;
}): ReactNode {
	const brandMarks = platformLogoDevMarks(platformLabels);
	const plainPlatformLabels = platformLabels.filter(
		(label) => !brandMarks.some((mark) => mark.name === label),
	);
	switch (tab) {
		case "about":
			return (
				<>
					<StatStrip
						className="mx-auto w-full max-w-4xl"
						items={buildGameStats({
							mainAndExtras:
								game.about.timeToBeat?.mainAndExtras ??
								game.about.timeToBeat?.mainStory,
							criticScore:
								extras?.critics.critics?.score ??
								extras?.critics.metacritic?.score,
							senseAverage: game.community.averageRating,
							senseRatings: game.community.ratingsCount,
						})}
					/>
					{media.status === "loading" ? (
						<div
							aria-hidden
							className="mx-auto h-64 w-full max-w-6xl rounded-[2rem] bg-background/60"
						/>
					) : media.status === "ready" ? (
						<GameMediaFrame media={media.data} title={game.title} />
					) : null}
					{credits.status === "loading" ? (
						<div aria-hidden className="mx-auto h-72 w-full max-w-5xl" />
					) : credits.status === "ready" ? (
						<GameCastArc credits={credits.data} />
					) : null}
					{platformLabels.length > 0 ? (
						<MovieDetailBodySection title="Where to play">
							{/* Logo.dev PNGs for the brand. A platform without a mark stays a text pill. */}
							<ul className="flex flex-wrap items-center justify-center gap-6">
								{brandMarks.map((logo) => (
									<li key={logo.logoUrl}>
										<Image
											src={logo.logoUrl}
											alt={logo.name}
											width={48}
											height={48}
											className="size-12 object-contain"
											unoptimized
										/>
									</li>
								))}
								{plainPlatformLabels.map((label) => (
									<li
										key={label}
										className="rounded-full bg-background px-4 py-2 text-foreground text-sm"
									>
										{label}
									</li>
								))}
							</ul>
						</MovieDetailBodySection>
					) : null}
					{extras ? <GameModesSection extras={extras} /> : null}
					{hourStats.length > 0 ? (
						<MovieDetailBodySection title="Time to beat">
							<ul className="mx-auto flex max-w-xl flex-wrap items-start justify-center gap-8">
								{hourStats.map((stat) => (
									<li key={stat.label} className="text-center">
										<p className="font-sans font-semibold text-2xl text-foreground tabular-nums">
											{stat.value}
										</p>
										<p className="mt-1 text-muted-foreground text-sm">
											{stat.label}
										</p>
									</li>
								))}
							</ul>
						</MovieDetailBodySection>
					) : null}
					{extras ? <GameCriticsSection extras={extras} /> : null}
					{extras ? <GameAwardsSection extras={extras} /> : null}
					<GameFriendsSection gameId={game.igdbId} />
					{extras ? <GameSeriesSection extras={extras} /> : null}
					<GameRelatedSection
						extras={extras}
						steamDlcNames={game.details.dlc}
					/>
					<GameSystemRequirements
						requirements={game.details.requirements}
						requirementsByPlatform={game.details.requirementsByPlatform ?? null}
						pcPlatforms={platformLabels.filter((label) =>
							["Windows", "macOS", "Linux"].includes(label),
						)}
					/>
				</>
			);
		case "buy":
			return (
				<GameWhereToBuy
					offers={game.whereToBuy?.offers ?? []}
					needsStoreRegion={game.whereToPlay.needsStoreRegion}
					coverUrl={game.coverUrl ? igdbPosterDisplayUrl(game.coverUrl) : null}
				/>
			);
		case "community":
			return (
				<div className="flex flex-col gap-10">
					<GameDetailCommunityReviews
						gameId={game.igdbId}
						gameTitle={game.title}
						coverUrl={game.coverUrl}
						averageRating={game.community.averageRating}
					/>
					<GameDetailPublicLists lists={publicLists} />
				</div>
			);
		case "achievements":
			return <GameAchievementsPanel gameId={game.igdbId} />;
		default: {
			const unreachable: never = tab;
			return unreachable;
		}
	}
}
