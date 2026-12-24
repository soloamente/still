"use client";

import { cn } from "@still/ui/lib/utils";
import { ChevronRight, Film, Tv } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { QUOTES_LOBBY_PAGE_HEADER_COPY } from "@/components/quotes/quotes-lobby-page-header";
import { FastJustifiedText } from "@/components/ui/fast-justified-text";
import { resolveQuoteAttribution } from "@/lib/quote-attribution";
import type { SavedQuoteLobbyItem } from "@/lib/quote-saved-types";
import { savedQuoteListingHref } from "@/lib/quotes-lobby";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/**
 * Figma 4523:486 — one lighter tile on the lobby panel.
 * Canvas (`bg-background`) sits above the darker `bg-card` shell.
 */
export const QUOTES_SAVED_OUTER_SHELL_CLASSNAME =
	"flex min-h-[16.5rem] items-stretch gap-1.5 rounded-[1.5625rem] bg-background p-3.5";

/** @deprecated Prefer `QUOTES_SAVED_OUTER_SHELL_CLASSNAME`. */
export const QUOTES_SAVED_CARD_CLASSNAME = QUOTES_SAVED_OUTER_SHELL_CLASSNAME;

/** Poster + quote share one tile in this frame — no nested card. */
export const QUOTES_SAVED_INNER_CARD_CLASSNAME = "contents";

function QuotesSavedSpeakerPill({ speaker }: { speaker: string }) {
	const initial = speaker.trim().charAt(0).toUpperCase() || "?";
	return (
		<div className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-card py-1.5 pr-3.5 pl-1.5">
			<span
				className="grid size-[1.4rem] shrink-0 place-items-center rounded-full bg-background font-medium text-[0.65rem] text-foreground"
				aria-hidden
			>
				{initial}
			</span>
			<span className="truncate font-medium text-[0.825rem] text-foreground">
				{speaker}
			</span>
		</div>
	);
}

/** Lobby cards cap body copy so tiles stay one height; overflow opens a sheet. */
const QUOTES_SAVED_BODY_LINE_CLAMP_CLASSNAME = "line-clamp-4";

/** Saved quote tile — Figma 4523:485 (poster, line, speaker, in-film time). */
export function QuotesSavedRow({ item }: { item: SavedQuoteLobbyItem }) {
	const listingHref = savedQuoteListingHref(item.listing);
	const drawerHeader = QUOTES_LOBBY_PAGE_HEADER_COPY.saved;
	const attribution = resolveQuoteAttribution({
		speaker: item.quote.speaker,
		timestampLabel: item.quote.timestampLabel,
	});

	const quoteBodyRef = useRef<HTMLQuoteElement>(null);
	const [quoteOverflows, setQuoteOverflows] = useState(false);
	const [readerOpen, setReaderOpen] = useState(false);

	// `line-clamp` hides overflow — compare scroll vs client height to offer “read full”.
	useLayoutEffect(() => {
		const el = quoteBodyRef.current;
		if (!el) return;
		const measure = () => {
			setQuoteOverflows(el.scrollHeight > el.clientHeight + 1);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
		// Text changes are reflected in layout; ResizeObserver re-runs measure().
	}, []);

	return (
		<article className={QUOTES_SAVED_OUTER_SHELL_CLASSNAME}>
			<Link
				href={listingHref}
				className={cn(
					"relative aspect-2/3 w-[7.75rem] shrink-0 self-stretch overflow-hidden rounded-[0.9375rem] bg-muted/20 sm:w-[9.5rem]",
					"transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100",
				)}
				aria-label={`Open ${item.listing.title}`}
			>
				{item.listing.posterUrl ? (
					<Image
						src={tmdbCorsSrc(item.listing.posterUrl)}
						crossOrigin={tmdbCrossOrigin(item.listing.posterUrl)}
						alt=""
						fill
						sizes="190px"
						className="object-cover"
						unoptimized
					/>
				) : (
					<div
						className="grid size-full place-items-center text-muted-foreground"
						aria-hidden
					>
						{item.listing.kind === "tv" ? (
							<Tv className="size-6 opacity-70" />
						) : (
							<Film className="size-6 opacity-70" />
						)}
					</div>
				)}
			</Link>

			<div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between px-2 py-0.5">
				<div className="min-h-0 min-w-0">
					<blockquote
						ref={quoteBodyRef}
						className={cn(
							QUOTES_SAVED_BODY_LINE_CLAMP_CLASSNAME,
							"text-pretty font-medium text-[1.125rem] text-foreground leading-normal",
						)}
					>
						&ldquo;{item.quote.body}&rdquo;
					</blockquote>
					{quoteOverflows ? (
						<button
							type="button"
							onClick={() => setReaderOpen(true)}
							className="mt-1.5 flex items-center gap-0.5 text-left font-medium text-[0.75rem] text-muted-foreground transition-colors [@media(hover:hover)]:hover:text-foreground"
						>
							Read full quote
							<ChevronRight
								className="size-3.5 shrink-0 opacity-70"
								aria-hidden
							/>
						</button>
					) : null}
				</div>

				<div className="mt-4 flex w-full min-w-0 items-center justify-between gap-3">
					{attribution.speaker ? (
						<QuotesSavedSpeakerPill speaker={attribution.speaker} />
					) : (
						<span className="min-w-0" />
					)}
					{attribution.timestampLabel ? (
						<time
							className="shrink-0 font-medium text-[0.825rem] text-foreground tabular-nums opacity-50"
							dateTime={attribution.timestampLabel}
						>
							{attribution.timestampLabel}
						</time>
					) : null}
				</div>
			</div>

			<DetailVaulSheet
				open={readerOpen}
				onOpenChange={setReaderOpen}
				title={`${drawerHeader.title} — ${item.listing.title}`}
				description={`${drawerHeader.subtitle}. Full quote text.`}
				appStack
			>
				<DetailDrawerScrollBody className="pb-12">
					{/*
					  Visible title stack matches `/quotes` lobby header (design foundations:
					  hierarchy, readable line length, centered editorial block in the sheet).
					*/}
					<div className="mx-auto mb-8 max-w-xl text-center">
						<p className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
							{item.listing.kind === "tv" ? "TV" : "Film"}
						</p>
						<h2 className="mt-2 text-balance font-medium text-[1.625rem] text-foreground leading-none tracking-[-0.04em] sm:text-[2rem]">
							{drawerHeader.title}
						</h2>
						<p className="mt-[0.9375rem] text-pretty text-muted-foreground text-sm leading-snug sm:text-base">
							{drawerHeader.subtitle}
						</p>
						<p className="mt-5 text-balance font-medium text-foreground text-sm sm:text-[0.9375rem]">
							{item.listing.title}
						</p>
					</div>

					<blockquote className="mx-auto max-w-xl font-medium text-[1.125rem] text-foreground leading-relaxed sm:text-lg">
						<FastJustifiedText text={`“${item.quote.body}”`} />
					</blockquote>
					<div className="mx-auto mt-8 flex max-w-xl flex-col gap-4 border-border border-t pt-8">
						<div className="flex flex-wrap items-center gap-3">
							{attribution.speaker ? (
								<QuotesSavedSpeakerPill speaker={attribution.speaker} />
							) : null}
							{attribution.timestampLabel ? (
								<time
									className="font-medium text-[0.825rem] text-muted-foreground tabular-nums"
									dateTime={attribution.timestampLabel}
								>
									{attribution.timestampLabel}
								</time>
							) : null}
						</div>
						<Link
							href={listingHref}
							className="inline-flex w-fit items-center gap-1 font-semibold text-foreground text-sm [@media(hover:hover)]:hover:underline"
							onClick={() => setReaderOpen(false)}
						>
							Open {item.listing.title}
							<ChevronRight className="size-4 shrink-0" aria-hidden />
						</Link>
					</div>
				</DetailDrawerScrollBody>
			</DetailVaulSheet>
		</article>
	);
}
