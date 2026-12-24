"use client";

import { OfficeGlyph18 } from "@still/ui/icons/nucleo-ui/OfficeGlyph18";
import type { ReactNode } from "react";

import { GameFactBadge } from "@/components/games/game-fact-badge";
import { SearchDialogGenreIcon } from "@/components/home/search-dialog-genre-icon";
import { SearchDialogStudioLogo } from "@/components/home/search-dialog-studio-logo";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import type {
	ListingCompany,
	ListingGenre,
	ListingSearchFacets,
} from "@/lib/listing-search-facets";
import { openListingSearch } from "@/lib/open-listing-search";

type ListingKind = "movie" | "tv";

const PLURAL: Record<ListingKind, string> = { movie: "films", tv: "shows" };

function searchGenre(listingKind: ListingKind, genre: ListingGenre): void {
	openListingSearch(listingKind, { kind: "genre", ...genre, listingKind });
}

function searchCompany(
	listingKind: ListingKind,
	company: ListingCompany,
	isNetwork: boolean,
): void {
	openListingSearch(listingKind, {
		kind: "studio",
		...company,
		...(isNetwork ? { catalogue: "network" as const } : {}),
	});
}

/** Under the title: every genre, each one a way into more like it. */
export function ListingGenreChips({
	genres,
	listingKind,
}: {
	genres: readonly ListingGenre[];
	listingKind: ListingKind;
}) {
	return (
		<ul className="flex flex-wrap items-center justify-center gap-x-1.5">
			{genres.map((genre) => (
				<li key={genre.id}>
					{/* The pill is 36px; the button around it is a full 44px target. */}
					<DetailMotionButton
						type="button"
						aria-label={`Search ${genre.name} ${PLURAL[listingKind]}`}
						onClick={() => searchGenre(listingKind, genre)}
						className="group flex h-11 items-center rounded-full focus-visible:outline-none"
					>
						<span className="flex h-9 items-center gap-1.5 rounded-full bg-foreground/8 pr-3.5 pl-2.5 font-medium text-foreground text-sm transition-colors duration-150 ease-out group-focus-visible:ring-2 group-focus-visible:ring-foreground [@media(hover:hover)]:group-hover:bg-foreground/14">
							<SearchDialogGenreIcon
								name={genre.name}
								className="size-4.5 shrink-0 text-foreground/70"
							/>
							{genre.name}
						</span>
					</DetailMotionButton>
				</li>
			))}
		</ul>
	);
}

function CompanyMark({
	company,
	isNetwork,
}: {
	company: ListingCompany;
	isNetwork: boolean;
}) {
	if (!company.logoUrl) {
		return (
			<OfficeGlyph18
				className="size-4 shrink-0 text-muted-foreground"
				aria-hidden
			/>
		);
	}
	return (
		<SearchDialogStudioLogo
			studioId={company.id}
			studioName={company.name}
			fallbackLogoUrl={company.logoUrl}
			variant="pillDialog"
			isGameStudio={isNetwork}
			className="-ml-1.5 bg-background"
		/>
	);
}

/** The searchable rows of the Details card. */
export function ListingFacetRows({
	facets,
	listingKind,
}: {
	facets: ListingSearchFacets;
	listingKind: ListingKind;
}) {
	const companyBadges = (
		companies: readonly ListingCompany[],
		isNetwork: boolean,
	): ReactNode[] =>
		companies.map((company) => (
			<GameFactBadge
				key={company.id}
				label={company.name}
				searchLabel={`Search ${PLURAL[listingKind]} from ${company.name}`}
				icon={<CompanyMark company={company} isNetwork={isNetwork} />}
				onSearch={() => searchCompany(listingKind, company, isNetwork)}
			/>
		));
	const rows = [
		{
			label: "Genres",
			badges: facets.genres.map((genre) => (
				<GameFactBadge
					key={genre.id}
					label={genre.name}
					searchLabel={`Search ${genre.name} ${PLURAL[listingKind]}`}
					icon={
						<SearchDialogGenreIcon
							name={genre.name}
							className="size-4 shrink-0 text-muted-foreground"
						/>
					}
					onSearch={() => searchGenre(listingKind, genre)}
				/>
			)),
		},
		{
			label: facets.networks.length === 1 ? "Network" : "Networks",
			badges: companyBadges(facets.networks, true),
		},
		{
			label: facets.studios.length === 1 ? "Studio" : "Studios",
			badges: companyBadges(facets.studios, false),
		},
	].filter((row) => row.badges.length > 0);

	return rows.map((row) => (
		<div key={row.label} className="min-w-0 sm:col-span-2">
			<dt className="text-muted-foreground text-sm">{row.label}</dt>
			<dd className="mt-2 flex flex-wrap gap-2">{row.badges}</dd>
		</div>
	));
}
