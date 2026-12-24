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
 *
 * The way back works the same: the open detail card keeps its name, and when a
 * lobby with that title renders, one tile claims the name so the card shrinks
 * back into its poster.
 */
export type ListingHeroKind = "movie" | "tv" | "game";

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
/**
 * Transition name → the tile instance that carries it. One tile per name, or
 * React aborts the transition (a lobby can show a title in a rail and a grid).
 */
const tileClaims = new Map<string, string>();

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
	tileClaims.set(listingHeroTransitionName(next.kind, next.id), next.tileId);
	for (const listener of listeners) listener();
}

/**
 * Detail card mount: remember the open title so its lobby tile can take the
 * name on the way back. Direct loads have no clicked tile, so no `tileId`.
 */
export function setOpenListingHero(kind: ListingHeroKind, id: number): void {
	if (pending?.kind === kind && pending.id === id) return;
	pending = { kind, id, href: "", posterUrl: null, tileId: "" };
	for (const listener of listeners) listener();
}

/**
 * Whether the tile `tileId` showing `kind`/`id` carries the transition name.
 * The first tile rendered for the open title claims it; the clicked tile
 * always owns it (set in `setPendingListingHero`).
 */
export function claimListingHeroTile(
	hero: PendingListingHero | null,
	kind: ListingHeroKind,
	id: number,
	tileId: string,
	/**
	 * `false` for tiles that sit over a detail page (drawers): they morph out
	 * when clicked but never take the open title's name — that card is on
	 * screen with it, and two mounted names is an error.
	 */
	canReceiveReturn = true,
): boolean {
	if (!hero || hero.kind !== kind || hero.id !== id) return false;
	const name = listingHeroTransitionName(kind, id);
	const owner = tileClaims.get(name);
	if (!canReceiveReturn) {
		return hero.tileId === tileId && owner === tileId;
	}
	if (owner === undefined) {
		tileClaims.set(name, tileId);
		return true;
	}
	return owner === tileId;
}

/** Named tile mount: (re)take its claim. */
export function holdListingHeroTile(
	kind: ListingHeroKind,
	id: number,
	tileId: string,
): void {
	tileClaims.set(listingHeroTransitionName(kind, id), tileId);
}

/** Tile unmount: free its claim so the next lobby's tile can take the name. */
export function releaseListingHeroTile(
	kind: ListingHeroKind,
	id: number,
	tileId: string,
): void {
	const name = listingHeroTransitionName(kind, id);
	if (tileClaims.get(name) === tileId) tileClaims.delete(name);
}

/**
 * The way back from a detail card to its lobby (header Movies / Games pill).
 *
 * Signed-in lobbies stack Today and Continue watching above the grid, so at
 * the default scroll (top) the poster sits below the fold and the card
 * shrinks off-screen — the morph is invisible. The return therefore skips
 * Next's scroll-to-top (`scroll: false`), the leaving detail card resets the
 * scroll to the top itself, and the lobby tile that takes the name then
 * scrolls itself back to where it sat when it was clicked — all inside the
 * one commit, before the browser captures the morph's end state.
 */
let openCardCount = 0;
let returnPending = false;
/** Viewport top of each named tile when its lobby unmounted (the click). */
const tileViewportTops = new Map<string, number>();

/** Detail card mounted / unmounted. */
export function trackListingHeroCardOpen(open: boolean): void {
	openCardCount = Math.max(0, openCardCount + (open ? 1 : -1));
}

/**
 * Call right before the lobby navigation. Returns whether to skip Next's
 * scroll reset (`scroll: false`) — only while a detail card is on screen.
 */
export function beginListingHeroReturn(): boolean {
	if (openCardCount === 0) return false;
	returnPending = true;
	return true;
}

/** `router.push(href, lobbyReturnNavigateOptions())` for lobby pills. */
export function lobbyReturnNavigateOptions(): { scroll: false } | undefined {
	return beginListingHeroReturn() ? { scroll: false } : undefined;
}

function isViewTransitionActive(): boolean {
	try {
		return document.documentElement.matches(":active-view-transition");
	} catch {
		return false;
	}
}

export type ListingHeroScrollSync = {
	/** Lenis caches the page height; the new page is taller than the old. */
	resize?: () => void;
	scrollTo: (
		target: number,
		options?: { immediate?: boolean; force?: boolean },
	) => void;
} | null;

function setDocumentScrollTop(top: number, lenis: ListingHeroScrollSync): void {
	lenis?.resize?.();
	lenis?.scrollTo(top, { immediate: true, force: true });
	window.scrollTo({ top, behavior: "instant" });
}

/**
 * Detail card unmount. On a lobby return, do what Next's skipped scroll
 * reset would have done (the tile corrects it in the same commit).
 */
export function finishListingHeroCardForReturn(
	lenis: ListingHeroScrollSync,
): void {
	if (!returnPending) return;
	setDocumentScrollTop(0, lenis);
	// Tiles mount in this same commit; anything later is not this return.
	setTimeout(() => {
		returnPending = false;
	}, 0);
}

/** Named tile unmount (the lobby leaving): remember where it sat on screen. */
export function rememberListingHeroTileTop(
	kind: ListingHeroKind,
	id: number,
	element: Element,
): void {
	tileViewportTops.set(
		listingHeroTransitionName(kind, id),
		element.getBoundingClientRect().top,
	);
}

/**
 * Named tile mount during a lobby return morph: scroll so the tile sits where
 * it was when clicked (centered when unknown), clamped into the viewport.
 */
export function revealListingHeroTileForReturn(
	kind: ListingHeroKind,
	id: number,
	element: Element,
	lenis: ListingHeroScrollSync,
): void {
	if (!returnPending || !isViewTransitionActive()) return;
	returnPending = false;
	const rect = element.getBoundingClientRect();
	const viewportHeight = window.innerHeight;
	if (rect.top >= 0 && rect.bottom <= viewportHeight) return;
	const remembered = tileViewportTops.get(listingHeroTransitionName(kind, id));
	const maxTop = Math.max(0, viewportHeight - rect.height);
	const wantedTop = Math.min(
		Math.max(remembered ?? (viewportHeight - rect.height) / 2, 0),
		maxTop,
	);
	setDocumentScrollTop(window.scrollY + rect.top - wantedTop, lenis);
}

export function usePendingListingHero(): PendingListingHero | null {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
