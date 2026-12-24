"use client";

import { type PlanTierId, tierRank } from "@still/plans";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { MeSubscriptionIdentityCard } from "@/components/profile/me-subscription-identity-card";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SETTINGS_PILL_CLASS,
	SettingsGroup,
	SettingsPage,
	SettingsRow,
} from "@/components/profile/settings-rows";
import { openInviteEarnDialog } from "@/components/referrals/invite-earn-dialog-root";
import { authClient } from "@/lib/auth-client";
import { errorCopy } from "@/lib/error-copy";
import { fetchSyncPolarCheckoutClient } from "@/lib/fetch-sync-polar-checkout-client";
import { fetchSyncPolarSubscriptionClient } from "@/lib/fetch-sync-polar-subscription-client";
import { openPolarCustomerPortal } from "@/lib/polar-checkout";
import type { SubscriptionBillingStatus } from "@/lib/subscription-identity-card";
import { toast } from "@/lib/toast";

/** In place: a router navigation would reopen Settings over itself. */
function dropCheckoutParams(): void {
	const url = new URL(window.location.href);
	url.searchParams.delete("checkout");
	url.searchParams.delete("checkout_id");
	window.history.replaceState(
		window.history.state,
		"",
		url.pathname + url.search,
	);
}

/** Settings → Subscription — identity card, Polar portal, upgrade CTAs, invite. */
export function MeSubscriptionSettings() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const { profile, effectiveTier, draft } = useSettingsForm();
	const { data: session } = authClient.useSession();
	const [portalLoading, setPortalLoading] = useState(false);

	const subscriptionTier = (profile.subscriptionTier ?? "still") as PlanTierId;
	const planOverride = (profile.planOverride ?? null) as PlanTierId | null;
	const subscriptionStatus = (profile.subscriptionStatus ??
		null) as SubscriptionBillingStatus;
	const billingInterval = profile.subscriptionInterval ?? null;
	const polarSubscriptionId = profile.polarSubscriptionId?.trim() ?? "";

	// Polar portal applies to paid subscriptions synced from webhooks.
	const canManagePolarBilling =
		polarSubscriptionId.length > 0 ||
		(subscriptionTier !== "still" &&
			(subscriptionStatus === "active" || subscriptionStatus === "past_due"));

	const showAttunedUpgrade = tierRank(effectiveTier) < tierRank("attuned");
	const showImmersedUpgrade = tierRank(effectiveTier) < tierRank("immersed");

	// Portal plan changes may arrive before webhooks — mirror Polar on page open.
	useEffect(() => {
		let cancelled = false;

		async function syncBillingFromPolar() {
			if (polarSubscriptionId.length === 0 && subscriptionTier === "still") {
				return;
			}

			try {
				const result = await fetchSyncPolarSubscriptionClient();
				if (cancelled || !result.synced) return;

				const tierChanged = result.tier !== subscriptionTier;
				const intervalChanged = result.interval !== billingInterval;
				if (tierChanged || intervalChanged) {
					router.refresh();
				}
			} catch {
				// Webhook remains source of truth when sync fails.
			}
		}

		void syncBillingFromPolar();

		return () => {
			cancelled = true;
		};
	}, [billingInterval, polarSubscriptionId, router, subscriptionTier]);

	useEffect(() => {
		const checkoutId = searchParams.get("checkout_id")?.trim() ?? "";
		const checkoutSuccess = searchParams.get("checkout") === "success";

		// Success dialog on /home handles checkout=success — keep sync-only path here.
		if (checkoutSuccess) {
			dropCheckoutParams();
			return;
		}

		async function finalizeCheckoutReturn() {
			if (!checkoutId) return;

			try {
				const result = await fetchSyncPolarCheckoutClient(checkoutId);
				if (result.synced) {
					router.refresh();
				}
			} catch {
				// Webhook remains source of truth when sync fails.
			}

			dropCheckoutParams();
		}

		void finalizeCheckoutReturn();
	}, [router, searchParams]);

	const handleManageSubscription = async () => {
		if (portalLoading) return;
		setPortalLoading(true);
		try {
			await openPolarCustomerPortal();
		} catch (error) {
			const message = errorCopy(
				error,
				"Couldn't open the billing page. Try again.",
			);
			toast.error(message);
		} finally {
			setPortalLoading(false);
		}
	};

	return (
		<SettingsPage>
			<MeSubscriptionIdentityCard
				handle={profile.handle}
				displayName={draft.displayName}
				staffRole={session?.user?.role ?? null}
				createdAt={session?.user?.createdAt ?? null}
				effectiveTier={effectiveTier}
				subscriptionTier={subscriptionTier}
				planOverride={planOverride}
				subscriptionStatus={subscriptionStatus}
				billingInterval={billingInterval}
				canManagePolarBilling={canManagePolarBilling}
				portalLoading={portalLoading}
				onManage={() => void handleManageSubscription()}
				showAttunedUpgrade={showAttunedUpgrade}
				showImmersedUpgrade={showImmersedUpgrade}
			/>

			<SettingsGroup title="Invite and earn">
				<SettingsRow
					title="Invite friends to Sense"
					description="They get 10% off their first paid plan. You earn badges, subscription months and profile flair."
					stacked
				>
					<button
						type="button"
						className={SETTINGS_PILL_CLASS}
						onClick={openInviteEarnDialog}
					>
						Invite friends
					</button>
				</SettingsRow>
			</SettingsGroup>
		</SettingsPage>
	);
}
