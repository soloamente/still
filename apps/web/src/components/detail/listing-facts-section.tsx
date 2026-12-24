import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { cn } from "@still/ui/lib/utils";

import { ListingFacetRows } from "@/components/detail/listing-search-links";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import type { FactRow } from "@/lib/listing-answers";
import type { ListingSearchFacets } from "@/lib/listing-search-facets";
import { MOVIE_DETAIL_SECTION } from "@/lib/movie-detail-sections";

/** Reference facts for a film or show, in the same card games use. */
export function ListingFactsSection({
	rows,
	links,
	facets,
	listingKind,
}: {
	rows: readonly FactRow[];
	links: readonly { label: string; url: string }[];
	facets: ListingSearchFacets;
	listingKind: "movie" | "tv";
}) {
	const hasFacets = Object.values(facets).some((list) => list.length > 0);
	if (rows.length === 0 && links.length === 0 && !hasFacets) return null;
	return (
		<MovieDetailBodySection id={MOVIE_DETAIL_SECTION.details} title="Details">
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
				{rows.length > 0 || hasFacets ? (
					<dl className="grid gap-x-10 gap-y-5 rounded-3xl bg-background p-5 sm:grid-cols-2 sm:p-7">
						<ListingFacetRows facets={facets} listingKind={listingKind} />
						{rows.map((row, i) => (
							<div
								key={row.label}
								className={cn(
									"min-w-0",
									// An odd last fact takes the full row instead of leaving a hole.
									i === rows.length - 1 &&
										rows.length % 2 === 1 &&
										"sm:col-span-2",
								)}
							>
								<dt className="text-muted-foreground text-sm">{row.label}</dt>
								<dd className="mt-1 text-pretty text-foreground text-sm tabular-nums leading-relaxed">
									{row.value}
								</dd>
							</div>
						))}
					</dl>
				) : null}
				{links.length > 0 ? (
					<ul className="flex flex-wrap justify-center gap-2">
						{links.map((link) => (
							<li key={link.label}>
								<a
									href={link.url}
									target="_blank"
									rel="noopener noreferrer"
									className="inline-flex h-11 items-center gap-1.5 rounded-full bg-background px-4 font-medium text-foreground text-sm transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [@media(hover:hover)]:hover:opacity-80"
								>
									{link.label}
									<ArrowUpRightGlyph18
										className="size-3 text-muted-foreground"
										aria-hidden
									/>
								</a>
							</li>
						))}
					</ul>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
