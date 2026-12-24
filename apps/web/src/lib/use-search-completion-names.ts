"use client";

import { useMemo, useState } from "react";

import type { CatalogTextSearchHit } from "@/lib/use-catalog-text-search";

type NamedPeople = {
	members: readonly { displayName: string }[];
	castCrew: readonly { name: string }[];
};

/**
 * Names the search field can finish, in the order they are listed. They come
 * only from results already on screen, so completing sends no request.
 */
export function useSearchCompletionNames({
	kind,
	rows,
	people,
}: {
	kind: "movie" | "tv" | "game" | "people" | "lists";
	/** Pass the hook's own array: a new identity means new results. */
	rows: readonly CatalogTextSearchHit[];
	people: NamedPeople;
}): string[] {
	// Old results stay up while a new tab loads; they must not name films in Games.
	const [loaded, setLoaded] = useState({ kind, rows });
	if (loaded.rows !== rows) setLoaded({ kind, rows });

	return useMemo(() => {
		if (kind === "lists") return [];
		if (kind === "people") {
			return [
				...people.members.map((member) => member.displayName),
				...people.castCrew.map((person) => person.name),
			];
		}
		return loaded.kind === kind ? loaded.rows.map((row) => row.title) : [];
	}, [kind, loaded, people.members, people.castCrew]);
}
