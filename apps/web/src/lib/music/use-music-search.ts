"use client";

import { useEffect, useMemo, useState } from "react";

import type { MusicFacetKind } from "@/lib/search-query-tags";
import { filterItems } from "./filter-search-items";
import { useMusicResource } from "./music-client";
import { releaseYear } from "./music-format";
import type { AlbumCard, SongCard } from "./music-types";
import { useStagedSearch } from "./use-staged-search";

export type MusicSearchView = "albums" | "songs";

export type MusicSearchItem = {
	id: string;
	href: string;
	title: string;
	line: string | null;
	coverUrl: string | null;
	/** Set for songs, which have more to show and can be played. */
	song?: SongCard;
};

type Answer = {
	albums: AlbumCard[];
	songs?: SongCard[];
};

const DEBOUNCE_MS = 300;
const MIN_QUERY = 2;
const POPULAR_PATH = "catalogue?sort=popular&limit=15";

export function musicSearchItems(
	answer: Answer,
	view: MusicSearchView,
): MusicSearchItem[] {
	if (view === "songs") {
		return (answer.songs ?? []).map((song) => ({
			id: song.id,
			href: `/music/songs/${song.id}`,
			title: song.title,
			line: [song.artistName, song.albumTitle].filter(Boolean).join(" · "),
			coverUrl: song.coverUrl,
			song,
		}));
	}
	return answer.albums.map((album) => ({
		id: album.id,
		href: `/music/albums/${album.id}`,
		title: album.title,
		line: [album.artistName, releaseYear(album.releaseDate)]
			.filter(Boolean)
			.join(" · "),
		coverUrl: album.coverUrl,
	}));
}

/** ⌘K → Music. With nothing typed it lists what people are playing now. */
export function useMusicSearch(
	query: string,
	isEnabled: boolean,
	facet: { facet: MusicFacetKind; name: string } | null,
) {
	const [view, setView] = useState<MusicSearchView>("albums");
	const text = query.trim();
	const [settled, setSettled] = useState(text);
	useEffect(() => {
		const id = window.setTimeout(() => setSettled(text), DEBOUNCE_MS);
		return () => window.clearTimeout(id);
	}, [text]);

	const isFiltered = facet !== null;
	const isBrowsing = !isFiltered && text.length < MIN_QUERY;
	const shownView = isBrowsing || isFiltered ? "albums" : view;
	const settledText = isBrowsing ? "" : settled;
	const path = !isEnabled
		? null
		: facet
			? `facet?${facet.facet}=${encodeURIComponent(facet.name)}`
			: settledText.length < MIN_QUERY
				? POPULAR_PATH
				: null;
	const isSearching =
		isEnabled && !isFiltered && settledText.length >= MIN_QUERY;
	const listed = useMusicResource<Answer>(path);
	const searched = useStagedSearch<Answer>(
		view,
		isSearching ? settledText : null,
	);
	const data = isSearching ? searched.data : listed.data;

	// The last answer stays up, dimmed, while the next one loads.
	const [last, setLast] = useState<{ data: Answer; view: MusicSearchView }>();
	if (data && last?.data !== data) setLast({ data, view: shownView });

	const found = useMemo(
		() =>
			last && last.view === shownView
				? musicSearchItems(last.data, shownView)
				: [],
		[last, shownView],
	);
	const items = useMemo(
		() => (isFiltered ? filterItems(found, text) : found),
		[found, isFiltered, text],
	);
	const names = useMemo(() => items.map((item) => item.title), [items]);
	const hasFailed =
		isEnabled &&
		(isSearching
			? searched.hasFailed
			: listed.status === "error" && !listed.data);
	/** The fast sources found nothing, and the slow one is still looking. */
	const isStillEmpty = isSearching && !searched.isDone && found.length === 0;

	return {
		view: shownView,
		setView,
		isBrowsing,
		/** Inside a genre or label there are only albums. */
		isFiltered,
		items: hasFailed ? [] : items,
		names,
		isLoading:
			isEnabled &&
			!hasFailed &&
			(!data ||
				isStillEmpty ||
				(!isBrowsing && !isFiltered && settled !== text)),
		hasFailed,
		reload: isSearching ? searched.reload : listed.reload,
	};
}
