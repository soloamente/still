"use client";

import type { PlanTierId } from "@still/plans";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { errorCopy } from "@/lib/error-copy";
import type { PublicPlanTier } from "@/lib/fetch-public-plans";
import { fetchSyncPolarSubscriptionClient } from "@/lib/fetch-sync-polar-subscription-client";
import {
	openPolarCustomerPortal,
	startPolarCheckout,
} from "@/lib/polar-checkout";
import { pricingTierCheckoutSlug } from "@/lib/pricing-tier-display";
import { toast } from "@/lib/toast";

export type BillingInterval = "month" | "year";

/** Everything between pressing a plan's button and arriving at Polar. */
export function usePricingCheckout({
	interval,
	viewerPlanId,
	canManageBilling,
	isSignedIn,
}: {
	interval: BillingInterval;
	viewerPlanId: PlanTierId | null;
	canManageBilling: boolean;
	isSignedIn: boolean;
}) {
	const router = useRouter();
	const { data: session } = authClient.useSession();
	const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<PublicPlanTier | null>(null);

	// A change made in the billing portal can land here before the webhook does.
	useEffect(() => {
		if (!isSignedIn || !canManageBilling) return;
		let isGone = false;
		fetchSyncPolarSubscriptionClient()
			.then((result) => {
				if (isGone || !result.synced) return;
				if (result.tier !== (viewerPlanId ?? "still")) router.refresh();
			})
			.catch(() => {
				// The webhook still brings the change in.
			});
		return () => {
			isGone = true;
		};
	}, [canManageBilling, isSignedIn, router, viewerPlanId]);

	async function goToCheckout(plan: PublicPlanTier): Promise<void> {
		const slug = pricingTierCheckoutSlug(plan, interval);
		if (!slug) {
			toast.error("This plan isn't on sale yet. Choose another one.");
			return;
		}
		if (!isSignedIn && !session) {
			router.push(`/sign-in?from=${encodeURIComponent(`/pricing#${plan.id}`)}`);
			return;
		}
		setBusyPlanId(plan.id);
		try {
			// Subscribers change plans in the portal, never through a second checkout.
			if (canManageBilling) await openPolarCustomerPortal();
			else await startPolarCheckout(slug);
		} catch (error) {
			toast.failed(
				errorCopy(
					error,
					canManageBilling
						? "Couldn't open billing. Try again."
						: "Couldn't open checkout. Try again.",
				),
				() => goToCheckout(plan),
			);
		} finally {
			setBusyPlanId(null);
		}
	}

	return {
		busyPlanId,
		/** The plan waiting for a yes: Devoted explains itself before checkout. */
		confirming,
		cancelConfirm: () => setConfirming(null),
		confirm: () => {
			const plan = confirming;
			setConfirming(null);
			if (plan) void goToCheckout(plan);
		},
		choose: (plan: PublicPlanTier) => {
			if (plan.id === "devoted") setConfirming(plan);
			else void goToCheckout(plan);
		},
	};
}
