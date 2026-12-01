"use client";

import { useSyncExternalStore } from "react";

/**
 * Poster → detail hero view transition (film/TV).
 *
 * Clicking a catalogue poster records which title was opened. That one tile,
 * the detail route's loading skeleton and the real hero backdrop then share a
 * `<ViewTransition>` name, so React morphs the poster into the hero frame on
 * the navigation and hands it to the backdrop when the page streams in.
 * Only the clicked tile is named — lobbies can show the same title twice.
 */
export type ListingHeroKind = "movie" | "tv";

export type PendingListingHero = {
	kind: ListingHeroKind;
	id: number;
	/** Detail pathname, e.g. `/movies/123` — the skeleton only shows art on that route. */
	href: string;
	posterUrl: string | null;
	/** `useId()` of the clicked tile — only that instance is named. */
	tileId: string;
};

/** `view-transition-class` for the poster ↔ hero morph (see `index.css`). */
export const LISTING_HERO_SHARE_CLASS = "listing-hero";

/**
 * Transition type on poster-link navigations. CSS scopes the morph timing and
 * the still sticky header to `:active-view-transition-type(listing-hero)`, so
 * other view transitions (e.g. the theme switch reveal) are untouched.
 */
export const LISTING_HERO_TRANSITION_TYPES = ["listing-hero"];

export function listingHeroTransitionName(
	kind: ListingHeroKind,
	id: number,
): string {
	return `listing-hero-${kind}-${id}`;
}

let pending: PendingListingHero | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const getSnapshot = () => pending;
const getServerSnapshot = (): PendingListingHero | null => null;

/** Call on the clicked poster before the navigation starts. */
export function setPendingListingHero(next: PendingListingHero): void {
	if (
		pending?.tileId === next.tileId &&
		pending.href === next.href &&
		pending.posterUrl === next.posterUrl
	) {
		return;
	}
	pending = next;
	for (const listener of listeners) listener();
}

export function usePendingListingHero(): PendingListingHero | null {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
