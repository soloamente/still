import type { CSSProperties } from "react";

import "@/app/_marketing/landing-canvas.css";
import { LANDING_SKIP_HREF } from "@/app/_marketing/landing-content";
import { LandingFooter } from "@/app/_marketing/landing-footer";
import { LandingClosing, LandingFaq } from "@/app/_marketing/landing-lower";
import { LANDING_SKIP_LINK_CLASS } from "@/app/_marketing/landing-mobbin-hero";
import { LandingNav } from "@/app/_marketing/landing-nav";
import {
	COMPANION_CLOSING,
	COMPANION_FAQ_ITEMS,
} from "@/lib/companion-page-copy";

import { CompanionActions } from "./companion-actions";
import { CompanionSetup } from "./companion-setup";
import { CompanionStory } from "./companion-story";

/** The public page for the browser extension, built like the landing page. */
export function CompanionPage() {
	return (
		<div
			className="landing-canvas min-h-dvh"
			style={{ "--landing-end": COMPANION_CLOSING.endColor } as CSSProperties}
		>
			<a href={LANDING_SKIP_HREF} className={LANDING_SKIP_LINK_CLASS}>
				Skip to content
			</a>
			<LandingNav />
			<main id="main-content" className="pb-0!">
				<CompanionStory />
				<CompanionSetup />
				<LandingFaq items={COMPANION_FAQ_ITEMS} />
				<LandingClosing
					headingLines={COMPANION_CLOSING.headingLines}
					picture={COMPANION_CLOSING.picture}
					isTopShaded
					pictureClassName="object-[80%_center] sm:object-center"
				>
					<CompanionActions />
				</LandingClosing>
			</main>
			<LandingFooter />
		</div>
	);
}
