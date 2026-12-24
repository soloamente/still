"use client";

import { useLenis } from "lenis/react";
import { usePathname } from "next/navigation";
import {
	type ReactNode,
	type RefObject,
	useEffect,
	useLayoutEffect,
	ViewTransition,
} from "react";

import {
	claimListingHeroTile,
	finishListingHeroCardForReturn,
	holdListingHeroTile,
	LISTING_HERO_SHARE_CLASS,
	type ListingHeroKind,
	listingHeroTransitionName,
	releaseListingHeroTile,
	rememberListingHeroTileTop,
	revealListingHeroTileForReturn,
	setOpenListingHero,
	trackListingHeroCardOpen,
	usePendingListingHero,
} from "@/lib/listing-hero-transition";

/**
 * Wraps a catalogue poster. Named only while it is the clicked tile, or the one
 * tile that takes the open title on the way back, so other tiles (including
 * another copy of the same title) never join a transition
 * (`default="none"`) — duplicate names would abort it.
 */
export function ListingHeroTileTransition({
	kind,
	id,
	tileId,
	canReceiveReturn = true,
	children,
}: {
	kind: ListingHeroKind;
	id: number;
	/** `useId()` of the tile that renders this wrapper. */
	tileId: string;
	/** `false` in drawers over a detail page — see `claimListingHeroTile`. */
	canReceiveReturn?: boolean;
	children: ReactNode;
}) {
	const hero = usePendingListingHero();
	const isActive = claimListingHeroTile(
		hero,
		kind,
		id,
		tileId,
		canReceiveReturn,
	);
	// Re-take the claim on mount: a dev Strict Mode cleanup (or a discarded render)
	// must not leave this named tile without its claim, or a second copy of the
	// title would also take the name and React aborts the transition.
	useEffect(() => {
		if (!isActive) return;
		holdListingHeroTile(kind, id, tileId);
		return () => releaseListingHeroTile(kind, id, tileId);
	}, [isActive, kind, id, tileId]);
	return (
		<ViewTransition
			name={isActive ? listingHeroTransitionName(kind, id) : undefined}
			share={LISTING_HERO_SHARE_CLASS}
			default="none"
		>
			{children}
		</ViewTransition>
	);
}

/**
 * Way back into a lobby: put the named tile where it sat when clicked, inside
 * the commit, so the card morphs onto a visible poster
 * (`beginListingHeroReturn`); when the lobby leaves, record that spot.
 *
 * Call it in the tile component that owns `anchorRef`'s element — not in
 * `ListingHeroTileTransition`, whose layout effects run before a parent
 * element's ref is attached (and after it is detached).
 */
export function useListingHeroTileAnchor(
	kind: ListingHeroKind,
	id: number,
	tileId: string,
	anchorRef: RefObject<Element | null>,
	canReceiveReturn = true,
): void {
	const hero = usePendingListingHero();
	const lenis = useLenis();
	const isActive = claimListingHeroTile(
		hero,
		kind,
		id,
		tileId,
		canReceiveReturn,
	);
	useLayoutEffect(() => {
		if (!isActive) return;
		const element = anchorRef.current;
		if (element) {
			revealListingHeroTileForReturn(kind, id, element, lenis ?? null);
		}
		return () => {
			const leaving = anchorRef.current;
			if (leaving) rememberListingHeroTileTop(kind, id, leaving);
		};
	}, [isActive, kind, id, anchorRef, lenis]);
}

/**
 * Wraps the detail skeleton's card. The route commits its skeleton first, so
 * the clicked poster morphs into this card right away. Named only on the
 * route the poster opened — direct loads have no poster to morph from.
 */
export function ListingHeroPendingCardTransition({
	children,
}: {
	children: ReactNode;
}) {
	const pending = usePendingListingHero();
	const pathname = usePathname();
	const name =
		pending && pending.href === pathname
			? listingHeroTransitionName(pending.kind, pending.id)
			: undefined;
	return (
		<ViewTransition name={name} share={LISTING_HERO_SHARE_CLASS} default="none">
			{children}
		</ViewTransition>
	);
}

/**
 * Wraps the real detail card so it takes over the skeleton card's name, and
 * records the open title so its lobby tile can take the name on the way back.
 */
export function ListingHeroCardTransition({
	kind,
	id,
	children,
}: {
	kind: ListingHeroKind;
	id: number;
	children: ReactNode;
}) {
	const lenis = useLenis();
	useEffect(() => {
		setOpenListingHero(kind, id);
	}, [kind, id]);
	// Count the open card so a lobby return can skip Next's scroll reset; on
	// unmount (that return's commit) reset the scroll the tile then adjusts.
	useLayoutEffect(() => {
		trackListingHeroCardOpen(true);
		return () => {
			trackListingHeroCardOpen(false);
			finishListingHeroCardForReturn(lenis ?? null);
		};
	}, [lenis]);
	return (
		<ViewTransition
			name={listingHeroTransitionName(kind, id)}
			share={LISTING_HERO_SHARE_CLASS}
			default="none"
		>
			{children}
		</ViewTransition>
	);
}
