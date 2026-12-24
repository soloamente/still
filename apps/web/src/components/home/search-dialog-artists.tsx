"use client";

import { Skeleton } from "@still/ui/components/skeleton";

import {
	PersonTile,
	TopPersonCard,
} from "@/components/home/search-dialog-person-card";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { artistLine } from "@/lib/music/music-format";
import type { ArtistCard } from "@/lib/music/music-types";
import type { PersonCard } from "@/lib/search-dialog-person";

const ROW_CLASS = "grid grid-cols-3 gap-2.5 @min-[34rem]:grid-cols-5";
const SKELETONS = ["a", "b", "c", "d", "e"];

const toPerson = (artist: ArtistCard): PersonCard => ({
	name: artist.name,
	profileUrl: musicCoverUrl(artist.photoUrl, 500),
	knownForDepartment: null,
	knownForTitles: [],
	line: artistLine(artist),
});

/** Singers, bands and producers in the People tab, as faces like everyone else. */
export function SearchDialogArtists({
	artists,
	isLoading,
	hasLead = false,
	title = "Artists",
	focusedIndex,
	indexBase,
	onSelect,
}: {
	artists: ArtistCard[];
	isLoading: boolean;
	/** The first one is who was searched for, and gets the large card. */
	hasLead?: boolean;
	title?: string;
	focusedIndex: number | null;
	indexBase: number;
	onSelect: (artist: ArtistCard) => void;
}) {
	if (!isLoading && artists.length === 0) return null;
	const cards = artists.map((artist, local) => ({
		id: artist.id,
		person: toPerson(artist),
		resultIndex: indexBase + local,
		isFocused: focusedIndex === indexBase + local,
		onSelect: () => onSelect(artist),
	}));
	const lead = hasLead ? cards[0] : undefined;
	const tiles = lead ? cards.slice(1) : cards;
	return (
		<section
			aria-label={title}
			aria-busy={isLoading}
			className="@container flex flex-col gap-2.5"
		>
			<h3 className="px-1 font-medium text-muted-foreground text-xs">
				{title}
			</h3>
			{isLoading ? (
				<div aria-hidden className={ROW_CLASS}>
					{SKELETONS.map((slot) => (
						<Skeleton
							key={slot}
							className="@2xl:aspect-5/6 aspect-3/4 rounded-2xl"
						/>
					))}
				</div>
			) : null}
			{!isLoading && lead ? <TopPersonCard {...lead} /> : null}
			{!isLoading && tiles.length > 0 ? (
				<ul className={ROW_CLASS}>
					{tiles.map(({ id, ...card }) => (
						<li key={id} className="min-w-0">
							<PersonTile {...card} />
						</li>
					))}
				</ul>
			) : null}
		</section>
	);
}
