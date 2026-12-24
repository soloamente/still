import { tmdbLogoUrlFromPath } from "@/lib/tmdb-logo-url";

export type ListingCompany = {
	id: number;
	name: string;
	logoUrl: string | null;
};
export type ListingGenre = { id: number; name: string };

/** What a film or show can be searched by from its own page. */
export type ListingSearchFacets = {
	genres: ListingGenre[];
	networks: ListingCompany[];
	studios: ListingCompany[];
};

type NamedRow = {
	id?: number | null;
	name?: string | null;
	logo_path?: string | null;
};

/** Co-productions can list twenty companies; the first few are the ones people know. */
const COMPANIES_SHOWN = 8;

function toCompanies(
	rows: readonly NamedRow[] | null | undefined,
): ListingCompany[] {
	const seen = new Set<number>();
	return (rows ?? [])
		.flatMap((row) => {
			const name = row.name?.trim();
			if (!row.id || !name || seen.has(row.id)) return [];
			seen.add(row.id);
			const logoUrl = tmdbLogoUrlFromPath(row.logo_path, "w185") ?? null;
			return [{ id: row.id, name, logoUrl }];
		})
		.slice(0, COMPANIES_SHOWN);
}

export function listingSearchFacets(
	json: {
		genres?: readonly NamedRow[] | null;
		networks?: readonly NamedRow[] | null;
		production_companies?: readonly NamedRow[] | null;
	} | null,
): ListingSearchFacets {
	return {
		genres: toCompanies(json?.genres).map(({ id, name }) => ({ id, name })),
		networks: toCompanies(json?.networks),
		studios: toCompanies(json?.production_companies),
	};
}
