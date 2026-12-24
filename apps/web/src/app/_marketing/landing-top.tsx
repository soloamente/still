import { cn } from "@still/ui/lib/utils";

import { LANDING_HERO } from "./landing-content";
import { LANDING_INTRO_RISE_CLASS, landingIntroDelay } from "./landing-intro";
import { LandingIntroGate } from "./landing-intro-gate";
import {
	LandingLookAroundLink,
	LandingSignUpLink,
} from "./landing-sign-up-link";
import { LandingTopRow } from "./landing-top-row";

/** Headline, the two ways in, and a row of real cards from the app. */
export function LandingTop() {
	return (
		<div className="relative isolate overflow-hidden bg-card pt-32 pb-8 sm:pt-44 sm:pb-12">
			<LandingIntroGate />
			<div className="flex flex-col items-center px-4 text-center">
				<h1
					className={cn(
						"text-balance font-sans font-semibold text-[clamp(2.375rem,3.6vw,4.25rem)] text-foreground leading-[1.04] tracking-[-0.035em]",
						LANDING_INTRO_RISE_CLASS,
					)}
					style={landingIntroDelay(0)}
				>
					{LANDING_HERO.headlineLines.map((line) => (
						<span key={line} className="block whitespace-nowrap">
							{line}
						</span>
					))}
				</h1>
				<p
					className={cn(
						"mt-4 max-w-[44ch] text-balance font-sans text-base text-foreground/80 sm:text-lg",
						LANDING_INTRO_RISE_CLASS,
					)}
					style={landingIntroDelay(1)}
				>
					{LANDING_HERO.subline}
				</p>
				<div
					className={cn(
						"mt-6 flex flex-wrap justify-center gap-2",
						LANDING_INTRO_RISE_CLASS,
					)}
					style={landingIntroDelay(2)}
				>
					<LandingSignUpLink />
					<LandingLookAroundLink />
				</div>
			</div>
			<div
				className={cn("mt-12 sm:mt-14", LANDING_INTRO_RISE_CLASS)}
				style={landingIntroDelay(3)}
			>
				<LandingTopRow />
			</div>
		</div>
	);
}
