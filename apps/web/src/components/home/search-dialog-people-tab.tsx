"use client";

import { cn } from "@still/ui/lib/utils";

import { SearchDialogArtists } from "@/components/home/search-dialog-artists";
import { SearchDialogPeopleResults } from "@/components/home/search-dialog-people-results";
import {
	PeopleResultsWall,
	PeopleWallSkeleton,
} from "@/components/home/search-dialog-people-wall";
import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";
import { hasArtistLead } from "@/lib/music/music-format";
import type { ArtistCard } from "@/lib/music/music-types";
import type { ProfileSearchHit } from "@/lib/profile-search-query";

/**
 * Typed results in the ⌘K People tab: Sense patrons first, then music artists,
 * then cast & crew
 * (photos first, see `photosFirst`). One index runs through both for the arrow keys.
 */
export function SearchDialogPeopleTab({
	query = "",
	members,
	artists = [],
	artistsLoading = false,
	castCrew,
	loading,
	keyboardFocusedIndex = null,
	onSelectMember,
	onSelectArtist,
	onSelectPerson,
}: {
	/** What was typed, to tell who was meant. */
	query?: string;
	members: ProfileSearchHit[];
	artists?: ArtistCard[];
	/** Artists come from a slower source; their place is held meanwhile. */
	artistsLoading?: boolean;
	castCrew: CastCrewSearchHit[];
	loading: boolean;
	keyboardFocusedIndex?: number | null;
	onSelectMember: (handle: string) => void;
	onSelectArtist?: (artist: ArtistCard) => void;
	onSelectPerson: (hit: CastCrewSearchHit) => void;
}) {
	if (members.length + artists.length + castCrew.length === 0) {
		return loading || artistsLoading ? (
			<PeopleWallSkeleton isBrowse={false} />
		) : null;
	}

	const artistLeads = hasArtistLead(artists, castCrew, query);
	return (
		<div className={cn("flex flex-col gap-2.5", loading && "opacity-55")}>
			<SearchDialogPeopleResults
				hits={members}
				loading={false}
				keyboardFocusedIndex={keyboardFocusedIndex}
				onSelect={onSelectMember}
			/>
			<SearchDialogArtists
				artists={artists}
				isLoading={artistsLoading}
				hasLead={artistLeads}
				focusedIndex={keyboardFocusedIndex}
				indexBase={members.length}
				onSelect={(artist) => onSelectArtist?.(artist)}
			/>
			{castCrew.length > 0 && (artists.length > 0 || artistsLoading) ? (
				<h3 className="px-1 pt-2 font-medium text-muted-foreground text-xs">
					Cast and crew
				</h3>
			) : null}
			{castCrew.length > 0 ? (
				<PeopleResultsWall
					people={castCrew}
					label="Cast and crew"
					hasLead={!artistLeads}
					focusedIndex={keyboardFocusedIndex}
					indexBase={members.length + artists.length}
					onSelect={onSelectPerson}
				/>
			) : null}
		</div>
	);
}
