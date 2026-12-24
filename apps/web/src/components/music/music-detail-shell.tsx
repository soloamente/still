"use client";

import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useRef } from "react";

import {
	LISTING_DETAIL_HERO_GEOMETRY_CLASS,
	ListingDetailAdaptiveTheme,
	ListingDetailHeroTint,
} from "@/components/detail/listing-detail-hero-art";
import { CREDITS_LINE_CLASS } from "@/components/music/music-credits";
import { MusicTitle } from "@/components/music/music-wordmark";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { musicCoverUrl } from "@/lib/music/music-cover";
import type { ArtistPhoto } from "@/lib/music/music-types";

/** The raised card every album, song and artist page sits on, tinted by the cover. */
export function MusicDetailShell({
	coverUrl,
	colorFrom,
	banner,
	header,
	hero,
	credits,
	children,
}: {
	coverUrl: string | null;
	/** A picture that gives the page its colour instead of the cover. */
	colorFrom?: string | null;
	/** A wide picture behind the top of the page. */
	banner?: ReactNode;
	header: ReactNode;
	hero: ReactNode;
	/** Who made the pictures on this page, at its foot. */
	credits?: ReactNode;
	children: ReactNode;
}) {
	const heroRef = useRef<HTMLDivElement>(null);
	const tintUrl = colorFrom ?? musicCoverUrl(coverUrl, 250);
	return (
		<div className="flex min-h-0 flex-1 flex-col bg-background">
			<ListingDetailAdaptiveTheme imageUrl={tintUrl} />
			<section
				className={cn(
					HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
					"music-detail-tone relative flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-visible px-4 pt-6 sm:px-6",
					LISTING_DETAIL_HERO_GEOMETRY_CLASS,
				)}
			>
				{hero ? (
					<ListingDetailHeroTint imageUrl={tintUrl} endRef={heroRef} />
				) : null}
				{banner}
				{header}
				<article className="relative z-10 flex min-h-0 flex-1 flex-col">
					<div ref={heroRef}>{hero}</div>
					{children}
				</article>
				<footer className="flex flex-col gap-2 px-4 pt-10 pb-6 text-center text-muted-foreground text-xs">
					{credits ? <div className={CREDITS_LINE_CLASS}>{credits}</div> : null}
					<p>
						Music data from MusicBrainz, ListenBrainz and Apple Music. Covers
						from the Cover Art Archive and Apple Music.
					</p>
				</footer>
			</section>
		</div>
	);
}

/** Cover, names, facts, actions, score: centred, in that order. */
export function MusicHero({
	media,
	eyebrow,
	title,
	mark,
	byline,
	facts,
	note,
	actions,
	rating,
}: {
	media?: ReactNode;
	eyebrow?: string | null;
	title: string;
	/** The title as a logo or a signature. */
	mark?: ArtistPhoto | null;
	byline?: ReactNode;
	facts: (string | null | undefined)[];
	/** Between the facts and the actions. */
	note?: ReactNode;
	actions: ReactNode;
	rating?: ReactNode;
}) {
	const line = facts.filter(Boolean).join(" · ");
	return (
		<div className="mx-auto flex w-full max-w-2xl flex-col items-center pt-12 pb-10 text-center sm:pt-14">
			{media}
			{eyebrow ? (
				<p className="mb-2 text-muted-foreground text-sm">{eyebrow}</p>
			) : null}
			<MusicTitle title={title} mark={mark ?? null} />
			{byline ? (
				<div className="mt-3 text-balance text-foreground/80 text-lg">
					{byline}
				</div>
			) : null}
			{line ? (
				<p className="mt-2 text-balance text-foreground/75 text-sm tabular-nums">
					{line}
				</p>
			) : null}
			{note}
			<div className="mt-7 flex w-full justify-center">{actions}</div>
			{rating ? <div className="mt-7">{rating}</div> : null}
		</div>
	);
}
