"use client";

import { cn } from "@still/ui/lib/utils";

import { LANDING_HEADING_CLASS } from "@/app/_marketing/landing-section";
import { COMPANION_HERO } from "@/lib/companion-page-copy";

import { CompanionActions } from "./companion-actions";
import { CompanionHeroPlayback } from "./companion-hero-playback";

/** An episode about to end, with the notice the extension puts over it. */
export function CompanionHero({
	onRate,
}: {
	onRate: (rating: number) => void;
}) {
	return (
		<div className="flex h-full min-h-[inherit] flex-col px-4 pt-[5.5rem] pb-4 sm:px-10 sm:pt-32 sm:pb-8">
			<div className="flex flex-col items-center text-center">
				<h1
					id="companion-hero-heading"
					className={cn(
						LANDING_HEADING_CLASS,
						"text-[clamp(2.5rem,4.6vw,5.5rem)] leading-[1.04]",
					)}
				>
					{COMPANION_HERO.headlineLines.map((line) => (
						<span key={line} className="block">
							{line}
						</span>
					))}
				</h1>
				<p className="mt-3 mb-5 max-w-[42ch] text-pretty font-sans text-base text-foreground/90 sm:mt-5 sm:mb-7 sm:text-xl">
					{COMPANION_HERO.subline}
				</p>
				<CompanionActions hasNote />
			</div>
			<CompanionHeroPlayback onRate={onRate} />
		</div>
	);
}
