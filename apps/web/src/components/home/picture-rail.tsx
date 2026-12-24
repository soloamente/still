"use client";

import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useRef } from "react";

import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME } from "@/lib/catalogue-poster-hover";
import {
	HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
	HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { useHorizontalScrollFades } from "@/lib/use-horizontal-scroll-fades";

const ARROW_CLASSNAME =
	"flex size-10 cursor-pointer items-center justify-center rounded-full text-foreground outline-none transition-[transform,opacity] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.96] disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none";

/** The card's gutter and the section's together. The first tile starts where the fade ends. */
const CARD_BLEED_CLASSNAME =
	"-mx-8 mask-[linear-gradient(to_right,transparent,#000_2rem,#000_calc(100%-2rem),transparent)] sm:-mx-10 sm:mask-[linear-gradient(to_right,transparent,#000_2.5rem,#000_calc(100%-2.5rem),transparent)]";

interface PictureRailProps {
	heading: string;
	/** What the row holds, for the arrows' names: "Earlier shows", "More shows". */
	noun: string;
	/** Changes when the tiles change, so the arrows re-measure. */
	contentKey: string;
	/** Straight on the page: take back the page gutter so tiles leave at the screen edge. */
	bleed?: boolean;
	/**
	 * Inside a detail page's card, under a `px-4` section: the row runs to both
	 * edges of the card and tiles dissolve there. A mask, so it is right on any
	 * colour the page has at that height.
	 */
	cardBleed?: boolean;
	/** Matches the headings around it, where they are larger. */
	headingClassName?: string;
	children: ReactNode;
}

/** A heading over a sideways row of wide pictures: Continue watching, Playing. */
export function PictureRail({
	heading,
	noun,
	contentKey,
	bleed = false,
	cardBleed = false,
	headingClassName,
	children,
}: PictureRailProps) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const { showStartFade, showEndFade } = useHorizontalScrollFades(
		scrollRef,
		true,
		contentKey,
	);

	const arrowClassName = cn(
		ARROW_CLASSNAME,
		// Off the page's edge the row lies on a card.
		bleed ? "bg-card" : "bg-background",
	);

	const scrollByPage = (direction: -1 | 1) => {
		const rail = scrollRef.current;
		if (!rail) return;
		const reduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		rail.scrollBy({
			left: direction * rail.clientWidth * 0.8,
			behavior: reduced ? "auto" : "smooth",
		});
	};

	return (
		<section aria-label={heading} className="shrink-0">
			<div className="flex min-h-10 items-center justify-between gap-4">
				<h2
					className={cn(
						"pl-1 font-semibold text-foreground text-lg tracking-tight sm:text-xl",
						headingClassName,
					)}
				>
					{heading}
				</h2>
				{/* Touch swipes the row. The arrows are for a mouse, and only when more is hidden. */}
				{showStartFade || showEndFade ? (
					<div className="hidden gap-2 [@media(hover:hover)]:flex">
						<button
							type="button"
							aria-label={`Earlier ${noun}`}
							disabled={!showStartFade}
							onClick={() => scrollByPage(-1)}
							className={arrowClassName}
						>
							<ChevronLeftGlyph18 aria-hidden className="size-4" />
						</button>
						<button
							type="button"
							aria-label={`More ${noun}`}
							disabled={!showEndFade}
							onClick={() => scrollByPage(1)}
							className={arrowClassName}
						>
							<ChevronRightGlyph18 aria-hidden className="size-4" />
						</button>
					</div>
				) : null}
			</div>
			{/*
			 * Scroll on a wrapper, not on `.t-avatar-group`. The scroller's insets are
			 * room for the picture's edge and the hover lift, so neither is clipped.
			 */}
			<div
				className={cn(
					"relative min-w-0 overflow-hidden",
					bleed ? "-mx-[15px]" : cardBleed ? CARD_BLEED_CLASSNAME : "-mx-1.5",
				)}
			>
				{bleed || cardBleed ? null : (
					<>
						<div
							aria-hidden
							className={cn(
								HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
								"transition-opacity duration-200 motion-reduce:transition-none",
								showStartFade ? "opacity-100" : "opacity-0",
							)}
						/>
						<div
							aria-hidden
							className={cn(
								HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
								"transition-opacity duration-200 motion-reduce:transition-none",
								showEndFade ? "opacity-100" : "opacity-0",
							)}
						/>
					</>
				)}
				<div
					ref={scrollRef}
					className={cn(
						CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME,
						"mt-0",
						bleed ? "px-[15px]" : cardBleed ? "px-8 sm:px-10" : "px-1.5",
					)}
					data-lenis-prevent-horizontal
				>
					<CataloguePosterGroup className="flex w-max gap-4">
						{children}
					</CataloguePosterGroup>
				</div>
			</div>
		</section>
	);
}
