"use client";

import { cn } from "@still/ui/lib/utils";
import { usePathname } from "next/navigation";
import { type ReactNode, ViewTransition } from "react";

import { LISTING_DETAIL_BACKDROP_MASK_CLASS } from "@/components/detail/listing-detail-backdrop";
import { LISTING_DETAIL_HERO_GEOMETRY_CLASS } from "@/components/detail/listing-detail-hero-art";
import {
	LISTING_HERO_SHARE_CLASS,
	type ListingHeroKind,
	listingHeroTransitionName,
	usePendingListingHero,
} from "@/lib/listing-hero-transition";

/**
 * Wraps a catalogue poster. Named only while it is the clicked tile instance,
 * so other tiles (including another copy of the same title) never join a
 * transition (`default="none"`) — duplicate names would abort it.
 */
export function ListingHeroTileTransition({
	tileId,
	children,
}: {
	/** `useId()` of the tile that renders this wrapper. */
	tileId: string;
	children: ReactNode;
}) {
	const pending = usePendingListingHero();
	const isActive = pending?.tileId === tileId;
	return (
		<ViewTransition
			name={
				isActive && pending
					? listingHeroTransitionName(pending.kind, pending.id)
					: undefined
			}
			share={LISTING_HERO_SHARE_CLASS}
			default="none"
		>
			{children}
		</ViewTransition>
	);
}

/**
 * Hero-sized stand-in inside the film/TV detail skeleton. The route commits
 * its skeleton first, so the clicked poster morphs into this frame right away;
 * the real backdrop takes the same name when the page streams in.
 * Renders nothing for direct loads (no clicked poster for this route).
 */
export function ListingHeroLoadingArt() {
	const pending = usePendingListingHero();
	const pathname = usePathname();
	if (!pending?.posterUrl || pending.href !== pathname) return null;

	return (
		<ViewTransition
			name={listingHeroTransitionName(pending.kind, pending.id)}
			share={LISTING_HERO_SHARE_CLASS}
			default="none"
		>
			<div
				aria-hidden
				className={cn(
					// Same geometry vars as the real hero so the frame lands where the backdrop will.
					LISTING_DETAIL_HERO_GEOMETRY_CLASS,
					"pointer-events-none absolute inset-x-0 top-0 z-0 h-(--detail-hero-backdrop-h) overflow-hidden rounded-t-[inherit]",
				)}
			>
				<div
					className={cn("absolute inset-0", LISTING_DETAIL_BACKDROP_MASK_CLASS)}
				>
					{/* Same URL the tile already decoded — no second network fetch. */}
					{/* biome-ignore lint/performance/noImgElement: plain img reuses the tile's decoded poster */}
					<img
						src={pending.posterUrl}
						alt=""
						decoding="sync"
						className="size-full scale-110 object-cover object-[50%_25%] blur-xl"
					/>
				</div>
			</div>
		</ViewTransition>
	);
}

/** Wraps the real hero backdrop so it receives the stand-in's name. */
export function ListingHeroBackdropTransition({
	kind,
	id,
	children,
}: {
	kind: ListingHeroKind;
	id: number;
	children: ReactNode;
}) {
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
