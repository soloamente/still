import type { Metadata } from "next";

import "./_marketing/landing-canvas.css";
import { headers } from "next/headers";
import { APP_METADATA_DEFAULT_TITLE, APP_NAME } from "@/lib/app-brand";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { OG_HOME_PATH } from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";
import { LandingBento } from "./_marketing/landing-bento";
import {
	LANDING_METADATA_DESCRIPTION,
	LANDING_SKIP_HREF,
} from "./_marketing/landing-content";
import { LandingExtension } from "./_marketing/landing-extension";
import { LandingFooter } from "./_marketing/landing-footer";
import { LandingLogTry } from "./_marketing/landing-log-try";
import { LandingClosing, LandingFaq } from "./_marketing/landing-lower";
import { LANDING_SKIP_LINK_CLASS } from "./_marketing/landing-mobbin-hero";
import { LandingNav } from "./_marketing/landing-nav";
import { LandingProfileDemo } from "./_marketing/landing-profile-demo";
import { LandingTaste } from "./_marketing/landing-spotlights";
import { LandingTop } from "./_marketing/landing-top";
import { LandingWall } from "./_marketing/landing-wall";

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/", {
		url: OG_HOME_PATH,
		alt: APP_NAME,
	});

	return {
		title: APP_METADATA_DEFAULT_TITLE,
		description: LANDING_METADATA_DESCRIPTION,
		openGraph: {
			type: "website",
			url: origin,
			siteName: APP_NAME,
			title: APP_METADATA_DEFAULT_TITLE,
			description: LANDING_METADATA_DESCRIPTION,
			...share.openGraph,
		},
		twitter: {
			card: "summary_large_image",
			title: APP_METADATA_DEFAULT_TITLE,
			description: LANDING_METADATA_DESCRIPTION,
			...share.twitter,
		},
	};
}

/**
 * Static, cached marketing page. Signed-in visitors never reach it: `proxy.ts`
 * validates the session (not mere cookie presence) and redirects to `/home`,
 * where the `(app)` layout sends un-onboarded patrons on to `/onboarding`.
 */
export default async function LandingPage() {
	return (
		<div className="landing-canvas min-h-dvh">
			<a href={LANDING_SKIP_HREF} className={LANDING_SKIP_LINK_CLASS}>
				Skip to content
			</a>
			<LandingNav />
			{/* No tab bar here, so drop the app shell's bottom reserve. */}
			<main id="main-content" className="pb-0!">
				<LandingTop />
				<LandingWall />
				<div className="flex flex-col gap-2 px-2 sm:gap-3 sm:px-3">
					<LandingProfileDemo />
					<LandingLogTry />
					<LandingTaste />
					<LandingBento />
					<LandingExtension />
				</div>
				<LandingFaq />
				<LandingClosing />
			</main>
			<LandingFooter />
		</div>
	);
}
