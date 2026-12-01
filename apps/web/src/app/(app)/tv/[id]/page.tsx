import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdultContentBlockedState } from "@/components/detail/adult-content-blocked-state";
import { ListingDetailCircleAsync } from "@/components/detail/listing-detail-circle-async";
import {
	buildListingDetailBackdropSlides,
	ListingDetailHero,
} from "@/components/detail/listing-detail-hero";
import { ListingDetailHeroSynopsis } from "@/components/detail/listing-detail-hero-synopsis";
import {
	ListingDetailScoreRow,
	tmdbHeroScore,
} from "@/components/detail/listing-detail-score-row";
import { DetailHomeStickyChromeSlot } from "@/components/movie/detail-home-sticky-chrome";
import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { MovieDetailHeroMedia } from "@/components/movie/movie-detail-hero-media";
import { MovieDetailQuotesPanel } from "@/components/movie/movie-detail-quotes-panel";
import { MovieDetailStudioMarks } from "@/components/movie/movie-detail-studio-marks";
import { MovieDetailViewShell } from "@/components/movie/movie-detail-view-shell";
import { MovieThemeProvider } from "@/components/movie/movie-theme-provider";
import { TodayPickDetailCue } from "@/components/movie/today-pick-detail-cue";
import { TvDetailAboutPanel } from "@/components/tv/tv-detail-about-panel";
import { TvDetailClientRoot } from "@/components/tv/tv-detail-client-root";
import { TvDetailCommunityAsync } from "@/components/tv/tv-detail-community-async";
import { TvDetailCommunityFallback } from "@/components/tv/tv-detail-community-fallback";
import { TvDetailPrimaryActions } from "@/components/tv/tv-detail-primary-actions";
import { accentFromGenres } from "@/lib/cinema-accents";
import { requireListingDetailApiData } from "@/lib/eden-api-error";
import { fetchListingTitleLogoUrlServer } from "@/lib/fetch-listing-title-logo-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { fetchTvDetailServer } from "@/lib/fetch-tv-detail-server";
import {
	buildHeroKindBits,
	compactHeroBits,
	formatHeroDate,
	heroCountryName,
	tvHeroContentRating,
} from "@/lib/listing-detail-hero-facts";
import { listingDetailHeroSynopsisBlurb } from "@/lib/listing-detail-hero-synopsis";
import {
	mapCastToArcCards,
	mapCrewToArcCards,
} from "@/lib/movie-cast-crew-arc";
import {
	buildMovieDetailSectionNavItems,
	movieDetailCreditsCrawlNavItem,
} from "@/lib/movie-detail-sections";
import {
	buildCrewRows,
	crewRowsToCreditsCrawlLines,
	festivalAndAwardKeywordNames,
	mergeMoreLikeThis,
	tvDetailKeywordList,
	tvNameRowsToMovieSummaries,
} from "@/lib/movie-detail-tmdb";
import { parseMovieDetailViewFromSearchParams } from "@/lib/movie-detail-view";
import { buildMovieRecognitionEntries } from "@/lib/movie-festival-recognition";
import {
	movieStudioMarks,
	movieStudioNameFallback,
} from "@/lib/movie-studio-credit";
import { buildMovieWatchProvidersViewModel } from "@/lib/movie-watch-providers";
import {
	ogImageMetadataFields,
	ogTitleTvPath,
} from "@/lib/og/og-image-metadata";
import { readCatalogTmdbWatchRegionPref } from "@/lib/profile-preferences";
import { TV_DETAIL_SECTION } from "@/lib/tv-detail-sections";

type Params = { id: string };

/** SQL aggregates may deserialize as strings — normalize before display. */
function toFiniteNumber(value: unknown): number | null {
	if (value == null) return null;
	const n = typeof value === "number" ? value : Number(value);
	return Number.isFinite(n) ? n : null;
}

/** Engagement chip counts always render (including zero). */
function toEngagementCount(value: unknown): number {
	const n = toFiniteNumber(value);
	return n != null ? Math.max(0, Math.floor(n)) : 0;
}

type TmdbJsonShape = {
	genres?: { id: number; name: string }[];
	status?: string | null;
	origin_country?: string[];
	content_ratings?: { results?: { iso_3166_1: string; rating?: string }[] };
	credits?: {
		cast?: {
			id: number;
			name: string;
			character?: string;
			profile_path: string | null;
		}[];
		crew?: {
			id: number;
			name: string;
			job?: string;
			department?: string;
			profile_path: string | null;
		}[];
	};
	similar?: {
		results?: { id: number; name: string; poster_path: string | null }[];
	};
	recommendations?: {
		results?: { id: number; name: string; poster_path: string | null }[];
	};
	keywords?: {
		results?: { id: number; name: string }[];
		keywords?: { id: number; name: string }[];
	};
	production_companies?: {
		id: number;
		name: string;
		logo_path: string | null;
	}[];
	"watch/providers"?: {
		results?: Record<
			string,
			{
				link?: string;
				flatrate?: {
					provider_id: number;
					provider_name: string;
					logo_path: string;
					display_priority?: number;
				}[];
				rent?: {
					provider_id: number;
					provider_name: string;
					logo_path: string;
					display_priority?: number;
				}[];
				buy?: {
					provider_id: number;
					provider_name: string;
					logo_path: string;
					display_priority?: number;
				}[];
			}
		>;
	};
} | null;

type CommunityShape = {
	averageRating: number | null;
	ratingsCount: number;
	watchesCount?: number;
	listsCount?: number;
	favoritesCount?: number;
	watchlistCount?: number;
};

type TvDetail = {
	tmdbId: number;
	title: string;
	originalTitle: string | null;
	overview: string | null;
	tagline: string | null;
	year: number | null;
	firstAirDate: string | null;
	lastAirDate: string | null;
	numberOfSeasons: number | null;
	numberOfEpisodes: number | null;
	episodeRuntime: number | null;
	posterPath: string | null;
	backdropPath: string | null;
	backdrop_url: string | null;
	poster_url: string | null;
	genreIds: number[];
	voteAverage: number | null;
	voteCount: number | null;
	paletteAccent: string | null;
	paletteMuted: string | null;
	paletteForeground: string | null;
	community: CommunityShape;
	screenshots?: { key: string; src: string; label: string }[];
	malEnrichment?: {
		malId: number;
		score: number | null;
		rank: number | null;
		popularity: number | null;
		status: string | null;
	} | null;
	tmdbJson: TmdbJsonShape;
};

export async function generateMetadata({
	params,
}: {
	params: Promise<Params>;
}) {
	const { id } = await params;
	const data = (await fetchTvDetailServer(id)) as {
		title?: string;
		tagline?: string | null;
		overview?: string | null;
	} | null;
	return {
		title: data?.title ?? "TV show",
		description:
			listingDetailHeroSynopsisBlurb(data?.overview) ??
			data?.tagline ??
			undefined,
		...ogImageMetadataFields(ogTitleTvPath(id), data?.title ?? "TV show"),
	};
}

export default async function TvShowPage({
	params,
	searchParams,
}: {
	params: Promise<Params>;
	searchParams: Promise<{
		view?: string;
		tab?: string;
		season?: string;
		episode?: string;
	}>;
}) {
	const { id } = await params;
	const sp = await searchParams;
	const view = parseMovieDetailViewFromSearchParams(sp);
	const numericId = Number(id);
	if (!Number.isFinite(numericId)) notFound();

	const [res, profileResult, titleLogoUrl] = await Promise.all([
		fetchTvDetailServer(id),
		fetchMeProfile(),
		fetchListingTitleLogoUrlServer("tv", id),
	]);
	const data = requireListingDetailApiData({
		data: res as (TvDetail & { adultBlocked?: boolean }) | null,
		error: null,
	});
	const mePrefs =
		profileResult === PROFILE_FETCH_FAILED
			? null
			: (profileResult?.preferences ?? null);
	const catalogWatchPref = readCatalogTmdbWatchRegionPref(mePrefs);
	const catalogWatchRegion =
		typeof catalogWatchPref === "string" && catalogWatchPref !== "ALL"
			? catalogWatchPref
			: null;
	if (
		(data as { code?: string }).code === "TMDB_UNCONFIGURED" &&
		typeof (data as { hint?: string }).hint === "string"
	) {
		const hint = (data as unknown as { hint: string }).hint;
		return (
			<div className="mx-auto max-w-lg p-8 text-center text-muted-foreground text-sm leading-relaxed">
				{hint}
			</div>
		);
	}
	if (data.adultBlocked) {
		const { accent: blockedAccent } = accentFromGenres(null);
		return (
			<MovieThemeProvider
				genreAccent={blockedAccent}
				paletteAccent={null}
				paletteMuted={null}
				paletteForeground={null}
			>
				<div className="bg-card">
					<AdultContentBlockedState />
				</div>
			</MovieThemeProvider>
		);
	}
	if (!data.title?.trim()) notFound();

	const j = data.tmdbJson;
	const arcCast = mapCastToArcCards(j?.credits?.cast);
	const arcCrew = mapCrewToArcCards(j?.credits?.crew);
	const fullCast = j?.credits?.cast ?? [];
	const creditsCrewRows = buildCrewRows(
		j?.credits?.crew as Parameters<typeof buildCrewRows>[0],
		80,
	);
	const crewRowsForCrawl = creditsCrewRows;
	const crewCrawlLines = crewRowsToCreditsCrawlLines(crewRowsForCrawl, {
		maxNamesPerRole: 8,
		maxRoles: 48,
	});
	const recSummaries = tvNameRowsToMovieSummaries(j?.recommendations?.results);
	const simSummaries = tvNameRowsToMovieSummaries(j?.similar?.results);
	const moreLikeThis = mergeMoreLikeThis(
		{ results: recSummaries },
		{ results: simSummaries },
	);
	const watchProviders = buildMovieWatchProvidersViewModel(
		j?.["watch/providers"]?.results,
	);
	const keywordNames = festivalAndAwardKeywordNames(
		tvDetailKeywordList(j?.keywords),
	);
	const recognitionEntries = buildMovieRecognitionEntries(
		keywordNames,
		[],
		data.year,
		[],
		{ limit: null },
	);
	const recognitionPresent = recognitionEntries.length > 0;

	const { accent: genreAccent } = accentFromGenres(j?.genres);

	const heroKindBits = buildHeroKindBits(
		"Series",
		(j?.genres ?? []).map((g) => g.name),
	);
	const seasons = data.numberOfSeasons ?? 0;
	const episodes = data.numberOfEpisodes ?? 0;
	const lastEpisode = formatHeroDate(data.lastAirDate);
	const heroMetaBits = compactHeroBits([
		data.year != null ? String(data.year) : null,
		seasons > 0 ? `${seasons} season${seasons === 1 ? "" : "s"}` : null,
		episodes > 0 ? `${episodes} episode${episodes === 1 ? "" : "s"}` : null,
		tvHeroContentRating(j?.content_ratings, catalogWatchRegion),
		heroCountryName(j?.origin_country?.[0]),
		j?.status,
		lastEpisode ? `Last episode: ${lastEpisode}` : null,
	]);
	const heroScores = [
		...tmdbHeroScore(toFiniteNumber(data.voteAverage)),
		...(data.malEnrichment?.score != null && data.malEnrichment.score > 0
			? [
					{
						label: "MyAnimeList",
						value: data.malEnrichment.score.toFixed(2),
						scale: "/10",
					},
				]
			: []),
	];
	const studioMarks = movieStudioMarks(j?.production_companies);
	const studioName = movieStudioNameFallback(j?.production_companies);

	const hasCast = arcCast.length > 0 || arcCrew.length > 0;
	const heroArtwork =
		(
			data as {
				hero_artwork?: { key: string; src: string; label: string }[];
			}
		).hero_artwork ?? [];
	const sectionNavItems = [
		...buildMovieDetailSectionNavItems({
			hasCast,
			hasAwards: recognitionPresent,
			hasPosters: heroArtwork.length > 1,
			hasStills: (data.screenshots?.length ?? 0) > 0,
		}),
		...(crewCrawlLines.length ? [movieDetailCreditsCrawlNavItem()] : []),
	];
	if (data.numberOfSeasons != null && data.numberOfSeasons > 0) {
		sectionNavItems.splice(1, 0, {
			id: TV_DETAIL_SECTION.progress,
			label: "Progress",
		});
	}
	const detailBasePath = `/tv/${data.tmdbId}`;
	const backdropSlides = buildListingDetailBackdropSlides(
		data.backdrop_url,
		data.screenshots,
	);
	const communityAverage = toFiniteNumber(data.community?.averageRating);
	const communityRatingsCount = Math.max(
		0,
		Math.floor(toFiniteNumber(data.community?.ratingsCount) ?? 0),
	);
	const engagementCounts = {
		watchesCount: toEngagementCount(data.community?.watchesCount),
		listsCount: toEngagementCount(data.community?.listsCount),
		favoritesCount: toEngagementCount(data.community?.favoritesCount),
		watchlistCount: toEngagementCount(data.community?.watchlistCount),
	};

	const hero = (
		<ListingDetailHero
			title={data.title}
			logoUrl={titleLogoUrl}
			hasBackdrop={backdropSlides.length > 0}
			posterMedia={
				<MovieDetailHeroMedia
					title={data.title}
					posterUrl={data.poster_url}
					backdropUrl={data.backdrop_url}
					artworkSlides={
						(
							data as {
								hero_artwork?: {
									key: string;
									src: string;
									label: string;
								}[];
							}
						).hero_artwork
					}
				/>
			}
			actions={<TvDetailPrimaryActions />}
			synopsis={
				<ListingDetailHeroSynopsis
					title={data.title}
					overview={data.overview}
				/>
			}
			kindBits={heroKindBits}
			metaBits={heroMetaBits}
			ratings={<ListingDetailScoreRow scores={heroScores} />}
			rating={
				<MovieDetailCommunityRatingHero
					variant="compact"
					communityAverage={communityAverage}
					communityRatingsCount={communityRatingsCount}
					engagementCounts={engagementCounts}
					listingKind="tv"
					listingId={data.tmdbId}
				/>
			}
			circle={
				<Suspense fallback={null}>
					<ListingDetailCircleAsync listingKind="tv" id={id} />
				</Suspense>
			}
			extras={
				<>
					<MovieDetailStudioMarks
						marks={studioMarks}
						nameFallback={studioName}
						listingKind="tv"
					/>
					<TodayPickDetailCue mediaKind="tv" tmdbId={data.tmdbId} />
				</>
			}
		/>
	);

	return (
		<MovieThemeProvider
			genreAccent={genreAccent}
			paletteAccent={data.paletteAccent}
			paletteMuted={data.paletteMuted}
			paletteForeground={data.paletteForeground}
		>
			<TvDetailClientRoot
				tvId={data.tmdbId}
				title={data.title}
				posterUrl={data.poster_url}
				averageRating={data.community?.averageRating ?? null}
			>
				<MovieDetailViewShell
					initialView={view}
					basePath={detailBasePath}
					movieId={data.tmdbId}
					title={data.title}
					listingKind="tv"
					stickyChrome={<DetailHomeStickyChromeSlot />}
					sectionNavItems={sectionNavItems}
					hero={hero}
					backdropSlides={backdropSlides}
					watchProviders={watchProviders}
					catalogWatchRegion={catalogWatchRegion}
					about={
						<TvDetailAboutPanel
							tvId={data.tmdbId}
							title={data.title}
							year={data.year}
							numberOfSeasons={data.numberOfSeasons}
							numberOfEpisodes={data.numberOfEpisodes}
							arcCast={arcCast}
							arcCrew={arcCrew}
							fullCast={fullCast}
							creditsCrewRows={creditsCrewRows}
							crewCrawlLines={crewCrawlLines}
							recognitionEntries={recognitionEntries}
							recognitionPresent={recognitionPresent}
							malEnrichment={data.malEnrichment ?? null}
							screenshots={data.screenshots ?? []}
							posters={heroArtwork}
							moreLikeThis={moreLikeThis}
						/>
					}
					community={
						<Suspense fallback={<TvDetailCommunityFallback />}>
							<TvDetailCommunityAsync
								tvId={id}
								tvTitle={data.title}
								tvPosterUrl={data.poster_url}
								communityAverage={communityAverage}
								communityRatingsCount={communityRatingsCount}
								engagementCounts={engagementCounts}
							/>
						</Suspense>
					}
					quotes={
						<MovieDetailQuotesPanel
							listingKind="tv"
							listingId={id}
							tmdbId={data.tmdbId}
							basePath={detailBasePath}
						/>
					}
				/>
			</TvDetailClientRoot>
		</MovieThemeProvider>
	);
}
