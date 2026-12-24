"use client";

import { useEffect, useMemo, useState } from "react";

import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";
import type { ProfileSearchHit } from "@/lib/profile-search-query";
import { useCastCrewSearch } from "@/lib/use-cast-crew-search";
import { useProfileSearch } from "@/lib/use-profile-search";

type PeopleTabResults = {
	members: ProfileSearchHit[];
	castCrew: CastCrewSearchHit[];
	total: number;
};

const NO_PEOPLE: PeopleTabResults = {
	members: [],
	castCrew: [],
	total: 0,
};

/**
 * People tab of ⌘K: Sense patrons and TMDb cast & crew for one query.
 * Both lookups land together — patrons sit above cast & crew, so showing
 * whichever answers first would push rows down under the pointer.
 *
 * `lookUpMembers` can be on without `enabled`: the Movies, Shows and Games empty
 * states offer the People tab when a patron matches what was typed.
 */
export function usePeopleTabSearch(
	query: string,
	{ enabled, lookUpMembers }: { enabled: boolean; lookUpMembers: boolean },
) {
	const castCrew = useCastCrewSearch(query, enabled);
	const members = useProfileSearch(query, enabled || lookUpMembers);
	const loading = enabled && (castCrew.loading || members.loading);

	const latest = useMemo<PeopleTabResults>(
		() =>
			enabled
				? {
						members: members.hits,
						castCrew: castCrew.results,
						total: members.hits.length + castCrew.totalResults,
					}
				: NO_PEOPLE,
		[enabled, members.hits, castCrew.results, castCrew.totalResults],
	);
	const [settled, setSettled] = useState<PeopleTabResults>(NO_PEOPLE);
	useEffect(() => {
		if (!loading) setSettled(latest);
	}, [loading, latest]);
	const shown = loading ? settled : latest;

	return {
		members: shown.members,
		castCrew: shown.castCrew,
		total: shown.total,
		loading,
		setupHint: castCrew.setupHint,
		memberMatchCount: members.hits.length,
		memberMatchesLoading: members.loading,
	};
}
