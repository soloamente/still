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
import { TvDetailMalMeta } from "@/components/tv/tv-detail-mal-meta";
import { TvEpisodeGuide } from "@/components/tv/tv-episode-guide";
import type { FactRow } from "@/lib/listing-answers";
import type { ListingSearchFacets } from "@/lib/listing-search-facets";
import type { ListingVideos } from "@/lib/listing-videos";
import type { ArcCreditCard } from "@/lib/movie-cast-crew-arc";
import {
	MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME,
	MOVIE_DETAIL_SECTION,
} from "@/lib/movie-detail-sections";
import type { buildCrewRows, TmdbMovieSummary } from "@/lib/movie-detail-tmdb";
import type { FestivalRecognitionEntry } from "@/lib/movie-festival-recognition";
import type { TvMalEnrichment } from "@/lib/tv-mal-enrichment";

/** TV About tab — cast, progress, awards, stills, credits (community is its own tab). */
export function TvDetailAboutPanel({
	tvId,
	title,
	numberOfSeasons,
	arcCast,
	arcCrew,
	fullCast,
	creditsCrewRows,
	recognitionEntries,
	recognitionPresent,
	malEnrichment,
	screenshots = [],
	posters = [],
	moreLikeThis,
	videos,
	factRows,
	factLinks,
	facets,
}: {
	tvId: number;
	title: string;
	numberOfSeasons: number | null;
	arcCast: ArcCreditCard[];
	arcCrew: ArcCreditCard[];
	fullCast: {
		id: number;
		name: string;
		character?: string;
		profile_path: string | null;
	}[];
	creditsCrewRows: ReturnType<typeof buildCrewRows>;
	recognitionEntries: FestivalRecognitionEntry[];
	recognitionPresent: boolean;
	malEnrichment?: TvMalEnrichment | null;
	screenshots?: MovieDetailHeroSlide[];
	/** TMDb posters (`hero_artwork`) for the Posters gallery. */
	posters?: MovieDetailHeroSlide[];
	moreLikeThis: TmdbMovieSummary[];
	videos: ListingVideos;
	factRows: FactRow[];
	factLinks: { label: string; url: string }[];
	facets: ListingSearchFacets;
}) {
	return (
		<div className={MOVIE_DETAIL_ABOUT_COLUMN_CLASSNAME}>
			<TvDetailMalMeta malEnrichment={malEnrichment} />

			{numberOfSeasons != null && numberOfSeasons > 0 ? (
				<TvEpisodeGuide tvId={tvId} numberOfSeasons={numberOfSeasons} />
			) : null}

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
							movieId={tvId}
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

			<FamiliarFacesSection listingKind="tv" tmdbId={tvId} />

			<ListingWatchOrderSection listingKind="tv" tmdbId={tvId} />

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
				listingKind="tv"
			/>

			<MovieDetailRelatedCatalogue movies={moreLikeThis} listingKind="tv" />
		</div>
	);
}
