"use client";

import type { PlanTierId } from "@still/plans";
import Link from "next/link";
import { useState } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type { PublicPlanTier } from "@/lib/fetch-public-plans";
import { pricingMaxAnnualSavingsPercent } from "@/lib/pricing-tier-display";

import { PricingDevotedConfirmDialog } from "./pricing-devoted-confirm-dialog";
import { type PricingCardHolder, PricingPlanCard } from "./pricing-plan-card";
import {
	type BillingInterval,
	usePricingCheckout,
} from "./use-pricing-checkout";

/** The four plans side by side, and the way to Polar. */
export function PricingPlans({
	plans,
	comingToDevoted,
	holder,
	viewerPlanId,
	canManageBilling,
	isSignedIn,
}: {
	/** Only what works today. */
	plans: PublicPlanTier[];
	/** Names of the Devoted perks that aren't ready. */
	comingToDevoted: string[];
	holder: PricingCardHolder;
	viewerPlanId: PlanTierId | null;
	canManageBilling: boolean;
	isSignedIn: boolean;
}) {
	const [interval, setInterval] = useState<BillingInterval>("year");
	const savings = pricingMaxAnnualSavingsPercent(plans);
	const checkout = usePricingCheckout({
		interval,
		viewerPlanId,
		canManageBilling,
		isSignedIn,
	});

	return (
		<>
			<div className="mt-9 flex flex-col items-center gap-3">
				<SegmentedPillToolbar
					layoutId="pricing-billing-interval"
					aria-label="How often you pay"
					value={interval}
					onChange={setInterval}
					options={[
						{ id: "year", label: "Yearly" },
						{ id: "month", label: "Monthly" },
					]}
				/>
				{savings != null ? (
					<p className="text-base text-foreground/75 tabular-nums">
						Yearly saves up to {savings}%
					</p>
				) : null}
			</div>

			<div className="mt-8 grid gap-3 sm:mt-10 md:grid-cols-2 xl:grid-cols-4 xl:gap-4">
				{plans.map((plan) => (
					<PricingPlanCard
						key={plan.id}
						plan={plan}
						plans={plans}
						interval={interval}
						holder={holder}
						viewerPlanId={viewerPlanId}
						canManageBilling={canManageBilling}
						isBusy={checkout.busyPlanId === plan.id}
						onChoose={checkout.choose}
					/>
				))}
			</div>

			<p className="mt-6 text-pretty text-center text-base text-foreground/75">
				Polar handles payments. Refunds are covered in the{" "}
				<Link
					href="/terms#plans-payments-and-refunds"
					className="rounded-sm text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
				>
					terms
				</Link>
				.
			</p>

			<PricingDevotedConfirmDialog
				open={checkout.confirming !== null}
				coming={comingToDevoted}
				onCancel={checkout.cancelConfirm}
				onConfirm={checkout.confirm}
			/>
		</>
	);
}
