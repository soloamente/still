"use client";

import { MusicGlyph18 } from "@still/ui/icons/nucleo-ui/MusicGlyph18";
import { OfficeGlyph18 } from "@still/ui/icons/nucleo-ui/OfficeGlyph18";

import { GameFactBadge } from "@/components/games/game-fact-badge";
import { openMusicFacetSearch } from "@/lib/open-music-search";
import type { MusicFacetKind } from "@/lib/search-query-tags";

/** Genres come in lower case: "electropop" reads "Electropop". */
export const facetLabel = (name: string): string =>
	name.charAt(0).toUpperCase() + name.slice(1);

export function MusicFacetIcon({
	facet,
	className,
}: {
	facet: MusicFacetKind;
	className?: string;
}) {
	const Icon = facet === "label" ? OfficeGlyph18 : MusicGlyph18;
	return <Icon className={className} aria-hidden />;
}

/** A genre or label that opens search with its other albums. */
export function MusicFacetBadge({
	facet,
	name,
}: {
	facet: MusicFacetKind;
	name: string;
}) {
	const label = facetLabel(name);
	return (
		<GameFactBadge
			label={label}
			searchLabel={`Search music: ${label}`}
			icon={
				<MusicFacetIcon
					facet={facet}
					className="size-4 shrink-0 text-muted-foreground"
				/>
			}
			onSearch={() => openMusicFacetSearch(facet, name)}
			className="bg-background"
		/>
	);
}
