import {
	filterMovieCatalogueResults,
	filterTvCatalogueResults,
} from "./adult-content-catalogue-filter";
import {
	type TmdbFetchOptions,
	type TmdbMovieSummary,
	type TmdbPersonSummary,
	type TmdbTvSummary,
	tmdbApi,
	tmdbImg,
} from "./tmdb";

export type LinkMatchKind = "movie" | "tv" | "person";

/** The title or person behind a pasted link, for the review composer. */
export type LinkMatch = {
	kind: LinkMatchKind;
	tmdbId: number;
	label: string;
	imageUrl: string | null;
	year: string | null;
};

export type LinkMatchTarget =
	| { imdbId: string }
	| { kind: LinkMatchKind; tmdbId: number };

function yearOf(date: string | undefined): string | null {
	return date?.slice(0, 4) || null;
}

async function movieMatch(
	row: TmdbMovieSummary | undefined,
	showAdultContent: boolean,
): Promise<LinkMatch | null> {
	if (!row?.title) return null;
	const [visible] = await filterMovieCatalogueResults([row], showAdultContent);
	if (!visible) return null;
	return {
		kind: "movie",
		tmdbId: visible.id,
		label: visible.title,
		imageUrl: tmdbImg.poster(visible.poster_path, "w185"),
		year: yearOf(visible.release_date),
	};
}

async function tvMatch(
	row: TmdbTvSummary | undefined,
	showAdultContent: boolean,
): Promise<LinkMatch | null> {
	if (!row?.name) return null;
	const [visible] = await filterTvCatalogueResults([row], showAdultContent);
	if (!visible) return null;
	return {
		kind: "tv",
		tmdbId: visible.id,
		label: visible.name,
		imageUrl: tmdbImg.poster(visible.poster_path, "w185"),
		year: yearOf(visible.first_air_date),
	};
}

function personMatch(
	row: (TmdbPersonSummary & { adult?: boolean }) | undefined,
	showAdultContent: boolean,
): LinkMatch | null {
	if (!row?.name || (row.adult && !showAdultContent)) return null;
	return {
		kind: "person",
		tmdbId: row.id,
		label: row.name,
		imageUrl: tmdbImg.profile(row.profile_path, "w185"),
		year: null,
	};
}

export async function findLinkMatch(
	target: LinkMatchTarget,
	opts: Pick<TmdbFetchOptions, "language"> & { showAdultContent: boolean },
): Promise<LinkMatch | null> {
	const { showAdultContent } = opts;
	if ("imdbId" in target) {
		const found = await tmdbApi.findByImdbId(target.imdbId, opts);
		return (
			(await movieMatch(found.movie_results?.[0], showAdultContent)) ??
			(await tvMatch(found.tv_results?.[0], showAdultContent)) ??
			personMatch(found.person_results?.[0], showAdultContent)
		);
	}
	switch (target.kind) {
		case "movie":
			return movieMatch(
				await tmdbApi.movieBasic(target.tmdbId, opts),
				showAdultContent,
			);
		case "tv":
			return tvMatch(
				await tmdbApi.tvBasic(target.tmdbId, opts),
				showAdultContent,
			);
		case "person":
			return personMatch(
				await tmdbApi.personBasic(target.tmdbId, opts),
				showAdultContent,
			);
	}
}
