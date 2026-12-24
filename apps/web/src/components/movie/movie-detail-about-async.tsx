import { cn } from "@still/ui/lib/utils";

import { FamiliarFacesSection } from "@/components/detail/familiar-faces-section";
import { ListingFactsSection } from "@/components/detail/listing-facts-section";
import { ListingVideosSection } from "@/components/detail/listing-videos-section";
import { ListingWatchOrderSection } from "@/components/movie/listing-watch-order-section";
import { MovieCastCrewArc } from "@/components/movie/movie-cast-crew-arc";
import { MovieDetailRelatedCatalogue } from "@/components/movie/movie-detail-explore-tabs";
import type { MovieDetailHeroSlide } from "@/components/movie/movie-detail-hero-media";
import { MovieDetailPostersSection } from "@/components/movie/movie-detail-posters-section";
import { MovieDetailStillsSection } from "@/components/movie/movie-detail-stills-carousel";
import { MoviePremieresFestivals } from "@/components/movie/movie-premieres-festivals";
import type { FactRow } from "@/lib/listing-answers";
import type { ListingSearchFacets } from "@/lib/listing-search-facets";
import type { ListingVideos } from "@/lib/listing-videos";
import type { ArcCreditCard } from "@/lib/movie-cast-crew-arc";
import {
	MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME,
	MOVIE_DETAIL_SECTION,
} from "@/lib/movie-detail-sections";
import type {
	buildCrewRows,
	PremiereRow,
	TmdbMovieSummary,
} from "@/lib/movie-detail-tmdb";
import { buildMovieRecognitionEntries } from "@/lib/movie-festival-recognition";
import { fetchWikidataMovieAwards } from "@/lib/wikidata-movie-awards";

export interface MovieDetailAboutAsyncProps {
	tmdbId: number;
	title: string;
	year: number | null;
	arcCast: ArcCreditCard[];
	arcCrew: ArcCreditCard[];
	fullCast: {
		id: number;
		name: string;
		character?: string;
		profile_path: string | null;
	}[];
	creditsCrewRows: ReturnType<typeof buildCrewRows>;
	imdbId: string | null;
	festivalKeywords: string[];
	premiereRows: PremiereRow[];
	screenshots?: MovieDetailHeroSlide[];
	/** TMDb posters (`hero_artwork`) for the Posters gallery. */
	posters?: MovieDetailHeroSlide[];
	moreLikeThis: TmdbMovieSummary[];
	videos: ListingVideos;
	factRows: FactRow[];
	factLinks: { label: string; url: string }[];
	facets: ListingSearchFacets;
}

/** About tab — cast, awards, stills, credits (community lives on its own tab). */
export async function MovieDetailAboutAsync(props: MovieDetailAboutAsyncProps) {
	const {
		tmdbId,
		title,
		year,
		arcCast,
		arcCrew,
		fullCast,
		creditsCrewRows,
		imdbId,
		festivalKeywords,
		premiereRows,
		screenshots = [],
		posters = [],
		moreLikeThis,
		videos,
		factRows,
		factLinks,
		facets,
	} = props;

	const wikidataAwards = await fetchWikidataMovieAwards({ tmdbId, imdbId });

	const recognitionEntries = buildMovieRecognitionEntries(
		festivalKeywords,
		premiereRows,
		year,
		wikidataAwards,
		{ limit: null },
	);
	const recognitionPresent = recognitionEntries.length > 0;

	return (
		<div className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}>
			{arcCast.length || arcCrew.length || recognitionPresent ? (
				<div
					className={cn(
						(arcCast.length || arcCrew.length) &&
							recognitionPresent &&
							"flex flex-col gap-10 sm:gap-12",
					)}
				>
					{arcCast.length || arcCrew.length ? (
						<MovieCastCrewArc
							movieId={tmdbId}
							cast={arcCast}
							crew={arcCrew}
							creditsCatalog={{
								title,
								cast: fullCast,
								crewRows: creditsCrewRows,
							}}
						/>
					) : null}

					{recognitionPresent ? (
						<MoviePremieresFestivals
							entries={recognitionEntries}
							listingTitle={title}
						/>
					) : null}
				</div>
			) : null}

			<FamiliarFacesSection listingKind="movie" tmdbId={tmdbId} />

			<ListingWatchOrderSection listingKind="movie" tmdbId={tmdbId} />

			<ListingVideosSection videos={videos} />

			<MovieDetailPostersSection posters={posters} title={title} />

			<MovieDetailStillsSection
				screenshots={screenshots}
				title={title}
				heading="Stills"
				sectionId={MOVIE_DETAIL_SECTION.stills}
			/>

			<ListingFactsSection
				rows={factRows}
				links={factLinks}
				facets={facets}
				listingKind="movie"
			/>

			<MovieDetailRelatedCatalogue movies={moreLikeThis} listingKind="movie" />
		</div>
	);
}
