import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdultContentBlockedState } from "@/components/detail/adult-content-blocked-state";
import { ListingDetailAnswers } from "@/components/detail/listing-detail-answers";
import { ListingDetailAvailabilityPill } from "@/components/detail/listing-detail-availability-pill";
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
import { ListingFinishTime } from "@/components/detail/listing-finish-time";
import { ListingGenreChips } from "@/components/detail/listing-search-links";
import { DetailHomeStickyChromeSlot } from "@/components/movie/detail-home-sticky-chrome";
import { MovieDetailAboutAsync } from "@/components/movie/movie-detail-about-async";
import { MovieDetailAboutFallback } from "@/components/movie/movie-detail-about-fallback";
import { MovieDetailCommunityFallback } from "@/components/movie/movie-detail-community-fallback";
import { MovieDetailCommunityPanel } from "@/components/movie/movie-detail-community-panel";
import { MovieDetailCommunityRatingHero } from "@/components/movie/movie-detail-community-rating-hero";
import { MovieDetailHeroMedia } from "@/components/movie/movie-detail-hero-media";
import { MovieDetailPrimaryActions } from "@/components/movie/movie-detail-primary-actions";
import { MovieDetailQuotesPanel } from "@/components/movie/movie-detail-quotes-panel";
import { MovieDetailStudioMarks } from "@/components/movie/movie-detail-studio-marks";
import { MovieDetailViewShell } from "@/components/movie/movie-detail-view-shell";
import { MovieThemeProvider } from "@/components/movie/movie-theme-provider";
import { TodayPickDetailCue } from "@/components/movie/today-pick-detail-cue";
import { accentFromGenres } from "@/lib/cinema-accents";
import { requireListingDetailApiData } from "@/lib/eden-api-error";
import { fetchListingTitleLogoUrlServer } from "@/lib/fetch-listing-title-logo-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { fetchMovieDetailServer } from "@/lib/fetch-movie-detail-server";
import {
	creditsSceneNote,
	type ListingFactsJson,
	listingExternalLinks,
	listingKeywordNames,
	movieFactRows,
	resolveViewerRegion,
	resolveWatchAnswer,
} from "@/lib/listing-answers";
import {
	compactHeroBits,
	formatHeroDate,
	formatHeroRuntime,
	heroCountryName,
	movieHeroCertification,
} from "@/lib/listing-detail-hero-facts";
import { listingDetailHeroSynopsisBlurb } from "@/lib/listing-detail-hero-synopsis";
import { listingSearchFacets } from "@/lib/listing-search-facets";
import {
	groupListingVideos,
	hasListingVideos,
	type TmdbVideo,
} from "@/lib/listing-videos";
import { movieNotYetAvailableCopy } from "@/lib/movie-availability-notice";
import {
	mapCastToArcCards,
	mapCrewToArcCards,
} from "@/lib/movie-cast-crew-arc";
import { buildMovieDetailSectionNavItems } from "@/lib/movie-detail-sections";
import {
	buildCrewRows,
	extractPremiereRows,
	festivalAndAwardKeywordNames,
	mergeMoreLikeThis,
} from "@/lib/movie-detail-tmdb";
import { parseMovieDetailViewFromSearchParams } from "@/lib/movie-detail-view";
import { buildMovieRecognitionEntries } from "@/lib/movie-festival-recognition";
import {
	movieStudioMarks,
	movieStudioNameFallback,
} from "@/lib/movie-studio-credit";
import { movieLooksTheatricalOnly } from "@/lib/movie-theatrical-only";
import { buildMovieWatchProvidersViewModel } from "@/lib/movie-watch-providers";
import {
	ogImageMetadataFields,
	ogTitleMoviePath,
} from "@/lib/og/og-image-metadata";
import { readCatalogTmdbWatchRegionPref } from "@/lib/profile-preferences";

type Params = { id: string };

export async function generateMetadata({
	params,
}: {
	params: Promise<Params>;
}) {
	const { id } = await params;
	const data = (await fetchMovieDetailServer(id)) as {
		title?: string;
		tagline?: string | null;
		overview?: string | null;
	} | null;
	return {
		title: data?.title ?? "Film",
		description:
			listingDetailHeroSynopsisBlurb(data?.overview) ??
			data?.tagline ??
			undefined,
		...ogImageMetadataFields(ogTitleMoviePath(id), data?.title ?? "Film"),
	};
}

type CommunityShape = {
	averageRating: number | null;
	ratingsCount: number;
	watchesCount?: number;
	listsCount?: number;
	favoritesCount?: number;
	watchlistCount?: number;
};

/** SQL aggregates may deserialize as strings — normalize before display. */
function toFiniteNumber(value: unknown): number {
	if (value == null) return 0;
	const n = typeof value === "number" ? value : Number(value);
	return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function toNullableFiniteNumber(value: unknown): number | null {
	if (value == null) return null;
	const n = typeof value === "number" ? value : Number(value);
	return Number.isFinite(n) ? n : null;
}

type TmdbJsonShape = {
	genres?: { id: number; name: string }[];
	origin_country?: string[];
	production_countries?: { iso_3166_1: string; name?: string }[];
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
		results?: { id: number; title: string; poster_path: string | null }[];
	};
	recommendations?: {
		results?: { id: number; title: string; poster_path: string | null }[];
	};
	keywords?: { keywords?: { id: number; name: string }[] };
	production_companies?: {
		id: number;
		name: string;
		logo_path: string | null;
	}[];
	release_dates?: {
		results: {
			iso_3166_1: string;
			release_dates: {
				certification: string;
				note?: string;
				release_date: string;
				type: number;
			}[];
		}[];
	};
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

type Detail = {
	tmdbId: number;
	imdbId: string | null;
	title: string;
	originalTitle: string | null;
	overview: string | null;
	tagline: string | null;
	year: number | null;
	runtime: number | null;
	releaseDate: string | null;
	status: string | null;
	posterPath: string | null;
	backdropPath: string | null;
	backdrop_url: string | null;
	poster_url: string | null;
	genreIds: number[];
	voteAverage: number | null;
	voteCount: number | null;
	/** Poster-derived palette rows; null until a detail API sync persisted them. */
	paletteAccent: string | null;
	paletteMuted: string | null;
	paletteForeground: string | null;
	community: CommunityShape;
	screenshots?: { key: string; src: string; label: string }[];
	tmdbJson: TmdbJsonShape;
};

export default async function MoviePage({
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

	const [requestHeaders, res, profileResult, titleLogoUrl] = await Promise.all([
		headers(),
		fetchMovieDetailServer(id),
		fetchMeProfile(),
		fetchListingTitleLogoUrlServer("movie", id),
	]);
	const data = requireListingDetailApiData({
		data: res as (Detail & { adultBlocked?: boolean }) | null,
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

	const j = data.tmdbJson;
	const arcCast = mapCastToArcCards(j?.credits?.cast);
	const arcCrew = mapCrewToArcCards(j?.credits?.crew);
	const fullCast = j?.credits?.cast ?? [];
	const creditsCrewRows = buildCrewRows(
		j?.credits?.crew as Parameters<typeof buildCrewRows>[0],
		80,
	);
	const moreLikeThis = mergeMoreLikeThis(j?.recommendations, j?.similar);
	const watchProviders = buildMovieWatchProvidersViewModel(
		j?.["watch/providers"]?.results,
	);
	// Empty Streaming tab — cinema-only copy when TMDb has theatrical but no digital yet.
	const theatricalOnly =
		watchProviders.providers.length === 0 &&
		movieLooksTheatricalOnly(j?.release_dates);
	const premiereRows = extractPremiereRows(j?.release_dates);
	const festivalKeywords = festivalAndAwardKeywordNames(j?.keywords?.keywords);
	const recognitionPresent =
		buildMovieRecognitionEntries(festivalKeywords, premiereRows, data.year, [])
			.length > 0;

	const { accent: movieAccent } = accentFromGenres(j?.genres);
	const tmdbAvg = toFiniteNumber(data.voteAverage);
	const communityAverage = toNullableFiniteNumber(
		data.community?.averageRating,
	);
	const communityRatingsCount = toFiniteNumber(data.community?.ratingsCount);
	const engagementCounts = {
		watchesCount: toFiniteNumber(data.community?.watchesCount),
		listsCount: toFiniteNumber(data.community?.listsCount),
		favoritesCount: toFiniteNumber(data.community?.favoritesCount),
		watchlistCount: toFiniteNumber(data.community?.watchlistCount),
	};

	const facets = listingSearchFacets(j);
	const heroMetaBits = compactHeroBits([
		"Movie",
		formatHeroDate(data.releaseDate) ??
			(data.year != null ? String(data.year) : null),
		formatHeroRuntime(data.runtime),
		movieHeroCertification(j?.release_dates, catalogWatchRegion),
		heroCountryName(
			j?.origin_country?.[0] ?? j?.production_countries?.[0]?.iso_3166_1,
		),
		data.status,
	]);
	const studioMarks = movieStudioMarks(j?.production_companies);
	const studioName = movieStudioNameFallback(j?.production_companies);
	const notYetAvailable = movieNotYetAvailableCopy({
		releaseDates: j?.release_dates,
		region: catalogWatchRegion,
		primaryReleaseDate: data.releaseDate,
		status: data.status,
	});

	// TMDb sends more than the page's own type lists.
	const factsJson = j as
		| (ListingFactsJson & {
				videos?: { results?: TmdbVideo[] };
		  })
		| null;
	const { region: viewerRegion } = resolveViewerRegion(
		catalogWatchRegion,
		requestHeaders,
	);
	const watchAnswer = resolveWatchAnswer(
		j?.["watch/providers"]?.results,
		viewerRegion,
	);
	const videos = groupListingVideos(factsJson?.videos?.results);
	const factLinks = listingExternalLinks(factsJson);
	const factRows = movieFactRows({
		title: data.title,
		originalTitle: data.originalTitle,
		region: viewerRegion,
		json: factsJson,
	});
	const sceneNote = creditsSceneNote(listingKeywordNames(factsJson));
	const isReleased =
		data.releaseDate != null &&
		new Date(data.releaseDate).getTime() <= Date.now();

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
			hasVideos: hasListingVideos(videos),
			hasDetails:
				factRows.length > 0 || factLinks.length > 0 || facets.genres.length > 0,
		}),
	];
	const detailBasePath = `/movies/${data.tmdbId}`;
	const backdropSlides = buildListingDetailBackdropSlides(
		data.backdrop_url,
		data.screenshots,
	);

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
			actions={
				<MovieDetailPrimaryActions
					movieId={data.tmdbId}
					title={data.title}
					posterUrl={
						data.poster_url ??
						(data.posterPath
							? `https://image.tmdb.org/t/p/w342${data.posterPath}`
							: null)
					}
					averageRating={communityAverage ?? tmdbAvg ?? null}
				/>
			}
			synopsis={
				<ListingDetailHeroSynopsis
					title={data.title}
					overview={data.overview}
					posterUrl={data.poster_url}
					kindLabel="Movie"
				/>
			}
			genres={
				facets.genres.length > 0 ? (
					<ListingGenreChips genres={facets.genres} listingKind="movie" />
				) : null
			}
			metaBits={heroMetaBits}
			ratings={
				<div className="flex w-full flex-col items-center gap-6">
					<ListingDetailScoreRow
						scores={tmdbHeroScore(toNullableFiniteNumber(data.voteAverage))}
					/>
					<ListingDetailAnswers
						basePath={detailBasePath}
						// The notice above the title already says when it comes out.
						watch={isReleased ? watchAnswer : null}
						notes={[
							...(isReleased && data.runtime
								? [
										{
											key: "finish",
											content: (
												<ListingFinishTime runtimeMinutes={data.runtime} />
											),
										},
									]
								: []),
							...(sceneNote ? [{ key: "scene", content: sceneNote }] : []),
						]}
					/>
				</div>
			}
			rating={
				<MovieDetailCommunityRatingHero
					variant="compact"
					communityAverage={communityAverage}
					communityRatingsCount={communityRatingsCount}
					engagementCounts={engagementCounts}
					listingKind="movie"
					listingId={data.tmdbId}
					movieId={data.tmdbId}
				/>
			}
			circle={
				<Suspense fallback={null}>
					<ListingDetailCircleAsync listingKind="movie" id={id} />
				</Suspense>
			}
			notice={
				notYetAvailable ? (
					<ListingDetailAvailabilityPill
						label={notYetAvailable.lead}
						when={notYetAvailable.when}
					/>
				) : null
			}
			studios={
				<MovieDetailStudioMarks
					marks={studioMarks}
					nameFallback={studioName}
					listingKind="movie"
				/>
			}
			extras={<TodayPickDetailCue mediaKind="movie" tmdbId={data.tmdbId} />}
		/>
	);

	return (
		<MovieThemeProvider
			genreAccent={movieAccent}
			paletteAccent={data.paletteAccent}
			paletteMuted={data.paletteMuted}
			paletteForeground={data.paletteForeground}
		>
			<MovieDetailViewShell
				initialView={view}
				basePath={detailBasePath}
				movieId={data.tmdbId}
				title={data.title}
				stickyChrome={<DetailHomeStickyChromeSlot />}
				sectionNavItems={sectionNavItems}
				hero={hero}
				backdropSlides={backdropSlides}
				posterUrl={data.poster_url}
				watchProviders={watchProviders}
				theatricalOnly={theatricalOnly}
				catalogWatchRegion={catalogWatchRegion}
				about={
					<Suspense fallback={<MovieDetailAboutFallback />}>
						<MovieDetailAboutAsync
							tmdbId={data.tmdbId}
							title={data.title}
							year={data.year}
							arcCast={arcCast}
							arcCrew={arcCrew}
							fullCast={fullCast}
							creditsCrewRows={creditsCrewRows}
							imdbId={data.imdbId}
							festivalKeywords={festivalKeywords}
							premiereRows={premiereRows}
							screenshots={data.screenshots ?? []}
							posters={heroArtwork}
							moreLikeThis={moreLikeThis}
							videos={videos}
							factRows={factRows}
							factLinks={factLinks}
							facets={facets}
						/>
					</Suspense>
				}
				community={
					<Suspense fallback={<MovieDetailCommunityFallback />}>
						<MovieDetailCommunityPanel
							id={id}
							tmdbId={data.tmdbId}
							numericId={numericId}
							title={data.title}
							communityAverage={communityAverage}
							communityRatingsCount={communityRatingsCount}
							engagementCounts={engagementCounts}
						/>
					</Suspense>
				}
				quotes={
					<MovieDetailQuotesPanel
						listingKind="movie"
						listingId={id}
						tmdbId={data.tmdbId}
						basePath={detailBasePath}
					/>
				}
			/>
		</MovieThemeProvider>
	);
}
