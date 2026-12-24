"use client";

import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import { TextMorph } from "torph/react";

import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";
import {
	LANDING_MAIN_PILL_CLASS,
	LANDING_QUIET_PILL_CLASS,
	LandingQuietLink,
} from "@/app/_marketing/landing-sign-up-link";
import { PricingFeatureIcon } from "@/components/pricing/pricing-feature-icon";
import { MembershipCard } from "@/components/profile/membership-card";
import {
	formatPlanPriceCents,
	type PublicPlanTier,
} from "@/lib/fetch-public-plans";
import {
	incrementalPricingFeatures,
	PRICING_PICK_TIER_ID,
	planAction,
	pricingTierIncludesFeatureLabel,
} from "@/lib/pricing-tier-display";

import type { BillingInterval } from "./use-pricing-checkout";

/** Whose name is printed on the cards. */
export type PricingCardHolder = {
	handle: string;
	name: string;
	memberSince: string | null;
};

function planPrice(plan: PublicPlanTier, interval: BillingInterval) {
	if (plan.id === "still") return { amount: "Free", note: "No card needed" };
	if (interval === "month" && plan.priceMonthlyCents != null) {
		return {
			amount: formatPlanPriceCents(plan.priceMonthlyCents),
			note: "Billed monthly",
		};
	}
	if (interval === "year" && plan.priceYearlyCents != null) {
		return {
			amount: formatPlanPriceCents(Math.round(plan.priceYearlyCents / 12)),
			note: `Billed ${formatPlanPriceCents(plan.priceYearlyCents)} yearly`,
		};
	}
	return null;
}

/** One plan: its membership card, its price, and what it does today. */
export function PricingPlanCard({
	plan,
	plans,
	interval,
	holder,
	viewerPlanId,
	canManageBilling,
	isBusy,
	onChoose,
}: {
	plan: PublicPlanTier;
	plans: PublicPlanTier[];
	interval: BillingInterval;
	holder: PricingCardHolder;
	viewerPlanId: PlanTierId | null;
	canManageBilling: boolean;
	isBusy: boolean;
	onChoose: (plan: PublicPlanTier) => void;
}) {
	const planId = plan.id as PlanTierId;
	const isPick = planId === PRICING_PICK_TIER_ID;
	const price = planPrice(plan, interval);
	const includes = pricingTierIncludesFeatureLabel(plan, plans);
	const action = planAction({ planId, viewerPlanId, canManageBilling });

	return (
		<article
			id={planId}
			aria-labelledby={`plan-${planId}`}
			className={cn(
				"flex scroll-mt-28 flex-col rounded-[2rem] p-3 font-sans sm:rounded-[2.25rem]",
				isPick ? "bg-[#383838]" : "bg-background",
			)}
		>
			<MembershipCard
				id={`pricing-card-${planId}`}
				{...holder}
				tier={planId}
				staffRole={null}
			/>

			<div className="flex flex-1 flex-col px-3 pt-6 pb-4 sm:px-4">
				<div className="flex min-h-8 items-center justify-between gap-3">
					<h2
						id={`plan-${planId}`}
						className="font-semibold text-2xl tracking-tight"
					>
						{plan.name}
					</h2>
					{isPick ? (
						<span className="rounded-full bg-foreground/12 px-3 py-1 font-medium text-sm">
							Our pick
						</span>
					) : null}
				</div>
				<p className="mt-1 text-pretty text-base text-foreground/75 xl:min-h-12">
					{plan.tagline}
				</p>

				{price ? (
					<div className="mt-5">
						<p className="flex items-baseline gap-2">
							<TextMorph
								as="span"
								className="font-semibold text-5xl tabular-nums leading-none tracking-[-0.04em]"
							>
								{price.amount}
							</TextMorph>
							{planId === "still" ? null : (
								<span className="text-base text-foreground/75">a month</span>
							)}
						</p>
						<TextMorph
							as="p"
							className="mt-2 text-base text-foreground/75 tabular-nums"
						>
							{price.note}
						</TextMorph>
					</div>
				) : null}

				<div className="mt-5 *:w-full">
					{action === "current" || action === "included" ? (
						<p className="inline-flex h-12 items-center justify-center rounded-full bg-foreground/6 font-medium text-base text-foreground/75">
							{action === "current" ? "Your plan" : "Included in your plan"}
						</p>
					) : action === "sign-up" ? (
						<LandingQuietLink href="/sign-up" label="Start free" />
					) : (
						<button
							type="button"
							disabled={isBusy}
							onClick={() => onChoose(plan)}
							className={cn(
								isPick ? LANDING_MAIN_PILL_CLASS : LANDING_QUIET_PILL_CLASS,
								LANDING_FOCUS_CLASS,
								"cursor-pointer disabled:cursor-default disabled:opacity-60",
							)}
						>
							{isBusy
								? "Opening…"
								: canManageBilling
									? `Switch to ${plan.name}`
									: `Choose ${plan.name}`}
						</button>
					)}
				</div>

				<ul className="mt-7 flex flex-col gap-3 text-base">
					{includes ? <li className="font-medium">{includes}, plus</li> : null}
					{incrementalPricingFeatures(plan, plans).map((feature) => (
						<li key={feature.key ?? feature.name} className="flex gap-3">
							<PricingFeatureIcon
								featureKey={feature.key}
								className="text-foreground/75"
							/>
							<span className="min-w-0 text-pretty">{feature.name}</span>
						</li>
					))}
				</ul>
				{planId === "devoted" ? (
					<p className="mt-5 text-pretty text-base text-foreground/75">
						More is on the way for Devoted, but it isn't ready.{" "}
						<a
							href="#coming"
							className={cn(
								"rounded-sm text-foreground underline underline-offset-4",
								LANDING_FOCUS_CLASS,
							)}
						>
							See what's coming
						</a>
					</p>
				) : null}
			</div>
		</article>
	);
}
