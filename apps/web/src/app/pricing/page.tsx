import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { type CSSProperties, Suspense } from "react";

import "@/app/_marketing/landing-canvas.css";
import { LANDING_SKIP_HREF } from "@/app/_marketing/landing-content";
import { LandingFooter } from "@/app/_marketing/landing-footer";
import { LANDING_SKIP_LINK_CLASS } from "@/app/_marketing/landing-mobbin-hero";
import {
	LandingNav,
	LandingNavGuest,
	LandingNavOpenApp,
} from "@/app/_marketing/landing-nav";
import {
	LANDING_HEADING_CLASS,
	LANDING_WIDTH_CLASS,
} from "@/app/_marketing/landing-section";
import { PricingComing } from "@/components/pricing/pricing-coming";
import { PricingComparisonTable } from "@/components/pricing/pricing-comparison-table";
import { PricingOtherPlansSection } from "@/components/pricing/pricing-other-plans-section";
import type { PricingCardHolder } from "@/components/pricing/pricing-plan-card";
import { PricingPlans } from "@/components/pricing/pricing-plans";
import { PricingQuestions } from "@/components/pricing/pricing-questions";
import { PricingShowcase } from "@/components/pricing/pricing-showcase";
import { InviteEarnDialogRoot } from "@/components/referrals/invite-earn-dialog-root";
import { APP_NAME } from "@/lib/app-brand";
import { authServer } from "@/lib/auth-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { fetchPublicPlans } from "@/lib/fetch-public-plans";
import { fetchRoadmap } from "@/lib/fetch-roadmap";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { formatMemberSince } from "@/lib/membership-card/stock";
import { OG_DEFAULT_PATH } from "@/lib/og/og-image-metadata";
import { buildPatronEntitlementsFromProfile } from "@/lib/patron-entitlements";
import { canManagePolarBilling } from "@/lib/polar-billing";
import { buildPricingFaqJsonLd } from "@/lib/pricing-faq";
import { comingFeatures, plansAvailableNow } from "@/lib/pricing-tier-display";
import { getSiteOrigin } from "@/lib/site-origin";

const DESCRIPTION = `${APP_NAME} is free to use. Attuned, Immersed and Devoted add past years in review, profile colors, themes and taste matches.`;
const FOOTER_COLOR = "#232323";
const VISITOR: PricingCardHolder = {
	handle: "you",
	name: "Your name",
	memberSince: null,
};

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/pricing", {
		url: OG_DEFAULT_PATH,
		alt: APP_NAME,
	});
	const title = `Pricing · ${APP_NAME}`;

	return {
		title: "Pricing",
		description: DESCRIPTION,
		alternates: { canonical: `${origin}/pricing` },
		robots: { index: true, follow: true },
		openGraph: {
			...share.openGraph,
			title,
			description: DESCRIPTION,
			url: `${origin}/pricing`,
			type: "website",
		},
		twitter: { ...share.twitter, title, description: DESCRIPTION },
	};
}

/** The person looking at the page: their plan, and the name on the cards. */
async function readViewer() {
	const visitor = {
		isSignedIn: false,
		planId: null as PlanTierId | null,
		canManageBilling: false,
		holder: VISITOR,
	};
	const session = await authServer();
	if (!session) return visitor;

	const profile = await fetchMeProfile();
	if (!profile || profile === PROFILE_FETCH_FAILED) {
		return { ...visitor, isSignedIn: true };
	}
	const entitlements = buildPatronEntitlementsFromProfile(profile);
	return {
		isSignedIn: true,
		planId: entitlements.effectiveTier,
		canManageBilling: canManagePolarBilling({
			polarSubscriptionId: profile.polarSubscriptionId,
			subscriptionTier: entitlements.subscriptionTier,
			subscriptionStatus: profile.subscriptionStatus,
		}),
		holder: {
			handle: profile.handle,
			name: profile.displayName?.trim() || profile.handle,
			memberSince: formatMemberSince(profile.createdAt),
		},
	};
}

async function PricingBody() {
	const [{ tiers }, viewer, roadmap, requestHeaders] = await Promise.all([
		// Fresh every time: the buttons must match what Polar sells right now.
		fetchPublicPlans({ cache: "no-store" }),
		readViewer(),
		fetchRoadmap(),
		headers(),
	]);
	const plans = plansAvailableNow(tiers);
	const coming = comingFeatures(tiers, roadmap);
	const faqJsonLd = buildPricingFaqJsonLd(getSiteOrigin(requestHeaders));

	return (
		<>
			<script
				type="application/ld+json"
				// biome-ignore lint/security/noDangerouslySetInnerHtml: static FAQPage JSON-LD
				dangerouslySetInnerHTML={{
					__html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
				}}
			/>
			<PricingPlans
				plans={plans}
				comingToDevoted={coming
					.filter((feature) => feature.planId === "devoted")
					.map((feature) => feature.name)}
				holder={viewer.holder}
				viewerPlanId={viewer.planId}
				canManageBilling={viewer.canManageBilling}
				isSignedIn={viewer.isSignedIn}
			/>
			<PricingShowcase thisYear={new Date().getUTCFullYear()} />
			<PricingComparisonTable plans={plans} />
			<PricingComing features={coming} />
			<PricingOtherPlansSection isSignedIn={viewer.isSignedIn} />
			<PricingQuestions />
			{viewer.isSignedIn ? <InviteEarnDialogRoot /> : null}
		</>
	);
}

async function NavAccount() {
	return (await authServer()) ? <LandingNavOpenApp /> : <LandingNavGuest />;
}

const FALLBACK_KEYS = ["still", "attuned", "immersed", "devoted"];

/** The shape of the four plans, so nothing jumps when they arrive. */
function PricingSkeleton() {
	return (
		<div role="status" aria-label="Loading the plans">
			<div className="mx-auto mt-9 h-11 w-48 rounded-full bg-background" />
			<div className="mt-8 grid gap-3 sm:mt-10 md:grid-cols-2 xl:grid-cols-4 xl:gap-4">
				{FALLBACK_KEYS.map((key) => (
					<div
						key={key}
						className="h-[46rem] rounded-[2rem] bg-background p-3 sm:rounded-[2.25rem]"
					>
						<div className="aspect-[1.75] rounded-3xl bg-foreground/6" />
					</div>
				))}
			</div>
		</div>
	);
}

/** Public pricing: what each plan does today, and what is still to come. */
export default function PricingPage() {
	return (
		<div
			className="landing-canvas min-h-dvh"
			style={{ "--landing-end": FOOTER_COLOR } as CSSProperties}
		>
			<a href={LANDING_SKIP_HREF} className={LANDING_SKIP_LINK_CLASS}>
				Skip to content
			</a>
			<LandingNav
				account={
					<Suspense fallback={null}>
						<NavAccount />
					</Suspense>
				}
			/>
			<main
				id="main-content"
				className="px-4 pt-32 pb-0! font-sans sm:px-10 sm:pt-44"
			>
				<div className={LANDING_WIDTH_CLASS}>
					<h1
						className={cn(
							LANDING_HEADING_CLASS,
							"text-center sm:text-[clamp(3rem,4.2vw,5rem)]",
						)}
					>
						<span className="block">Start free.</span>
						<span className="block">Go deeper when you want.</span>
					</h1>
					<p className="mx-auto mt-5 max-w-[48ch] text-balance text-center text-foreground/80 text-lg sm:text-xl">
						Logging, reviews and lists cost nothing. Paid plans add your past
						years, your colors and a closer look at other people's taste.
					</p>
					<Suspense fallback={<PricingSkeleton />}>
						<PricingBody />
					</Suspense>
				</div>
			</main>
			<LandingFooter />
		</div>
	);
}
