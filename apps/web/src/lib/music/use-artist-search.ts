"use client";

import { useEffect, useState } from "react";

import { artistsNamed } from "./music-format";
import type { ArtistCard } from "./music-types";
import { useStagedSearch } from "./use-staged-search";

const DEBOUNCE_MS = 300;
const MIN_QUERY = 2;

/**
 * Music artists for the People tab of ⌘K. Kept apart from cast and crew: the
 * music catalogue can take seconds, and the rest shouldn't wait for it.
 */
export function useArtistSearch(query: string, isEnabled: boolean) {
	const text = query.trim();
	const [settled, setSettled] = useState(text);
	useEffect(() => {
		const id = window.setTimeout(() => setSettled(text), DEBOUNCE_MS);
		return () => window.clearTimeout(id);
	}, [text]);

	const isActive = isEnabled && text.length >= MIN_QUERY;
	const { data, isDone } = useStagedSearch<{ artists: ArtistCard[] }>(
		"artists",
		isActive && settled.length >= MIN_QUERY ? settled : null,
	);
	const isSettled = settled === text;
	const artists =
		isActive && isSettled ? artistsNamed(data?.artists ?? [], text) : [];
	return {
		artists,
		isLoading: isActive && (!isSettled || (artists.length === 0 && !isDone)),
	};
}
