"use client";

import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { MembershipCard } from "@/components/profile/membership-card";
import { formatMemberSince } from "@/lib/membership-card/stock";
import {
	formatSubscriptionBillingInterval,
	SUBSCRIPTION_TIER_LABELS,
	SUBSCRIPTION_TIER_TAGLINES,
	type SubscriptionBillingStatus,
	subscriptionStatusBadgeCopy,
} from "@/lib/subscription-identity-card";

export type { SubscriptionBillingStatus } from "@/lib/subscription-identity-card";

const PRESSABLE_PILL_CLASS =
	"transition-[transform,colors] duration-150 ease-out active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100";

const CARD_ID = "me-subscription-identity-card";

function PlanStatusBadge({
	status,
	className,
}: {
	status: SubscriptionBillingStatus;
	className?: string;
}) {
	const copy = subscriptionStatusBadgeCopy(status);
	return (
		<span
			className={cn(
				"inline-flex items-center rounded-full px-2.5 py-1 font-medium text-xs",
				copy.className,
				className,
			)}
		>
			{copy.label}
		</span>
	);
}

/**
 * Settings → Subscription: the membership card, with the plan, its status and the
 * upgrade links beside it. Billing actions are on the back of the card.
 */
export function MeSubscriptionIdentityCard({
	handle,
	displayName,
	staffRole,
	createdAt,
	effectiveTier,
	subscriptionTier,
	planOverride,
	subscriptionStatus,
	billingInterval,
	canManagePolarBilling,
	portalLoading,
	onManage,
	showAttunedUpgrade,
	showImmersedUpgrade,
}: {
	handle: string;
	displayName: string;
	staffRole: string | null;
	/** When the account was made. Null while the session loads. */
	createdAt: Date | string | null;
	effectiveTier: PlanTierId;
	subscriptionTier: PlanTierId;
	planOverride: PlanTierId | null;
	subscriptionStatus: SubscriptionBillingStatus;
	billingInterval: "month" | "year" | null;
	canManagePolarBilling: boolean;
	portalLoading: boolean;
	onManage: () => void;
	showAttunedUpgrade: boolean;
	showImmersedUpgrade: boolean;
}) {
	const [flipped, setFlipped] = useState(false);
	const flipControlRef = useRef<HTMLButtonElement>(null);
	const manageButtonRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!flipped) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			// Anything opened over Settings keeps its own Escape.
			const target = event.target as Node;
			if (target !== document.body && !panelRef.current?.contains(target))
				return;
			// Turn the card back first; the next Escape closes Settings.
			event.preventDefault();
			event.stopImmediatePropagation();
			setFlipped(false);
			flipControlRef.current?.focus();
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [flipped]);

	const flipLabel = flipped ? "Show identity" : "Show billing";

	const handleFlipToggle = () => {
		const next = !flipped;
		setFlipped(next);
		window.requestAnimationFrame(() => {
			if (next && canManagePolarBilling) {
				manageButtonRef.current?.focus();
			} else {
				flipControlRef.current?.focus();
			}
		});
	};

	const tierLabel = SUBSCRIPTION_TIER_LABELS[effectiveTier];
	const tierTagline = SUBSCRIPTION_TIER_TAGLINES[effectiveTier];
	const intervalLabel = formatSubscriptionBillingInterval(billingInterval);
	const name = displayName.trim() || handle;

	return (
		<div
			ref={panelRef}
			className="relative flex flex-col overflow-hidden rounded-mobbin-3xl bg-background"
		>
			{/* Says which side is up; the side facing away is inert. */}
			<p className="sr-only" role="status" aria-live="polite">
				{flipped
					? `Showing billing for ${tierLabel}`
					: `Showing membership card for ${tierLabel}`}
			</p>

			<div className="grid w-full grid-cols-[minmax(0,1fr)] items-center gap-7 p-2 pb-6 sm:p-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:gap-10">
				<div className="flex w-full justify-center">
					<MembershipCard
						id={CARD_ID}
						handle={handle}
						name={name}
						tier={effectiveTier}
						staffRole={staffRole}
						memberSince={formatMemberSince(createdAt)}
						flipped={flipped}
						billing={{
							status: subscriptionStatus,
							intervalLabel,
							planOverride,
							paidTier: subscriptionTier,
							canManage: canManagePolarBilling,
							portalLoading,
							onManage,
							manageButtonRef,
						}}
					/>
				</div>

				<aside className="mx-auto flex w-full min-w-0 max-w-md flex-col gap-5 text-center xl:mx-0 xl:max-w-none xl:items-start xl:text-left">
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">Your plan</p>
						<p className="text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-4xl">
							{tierLabel}
						</p>
						<p className="text-pretty text-muted-foreground text-sm leading-relaxed">
							{tierTagline}
						</p>
					</div>

					<div className="flex flex-wrap items-center justify-center gap-2 xl:justify-start">
						<PlanStatusBadge status={subscriptionStatus} />
						{intervalLabel ? (
							<span className="text-muted-foreground text-sm">
								{intervalLabel}
							</span>
						) : null}
					</div>

					<div className="flex flex-wrap items-center justify-center gap-2 xl:justify-start">
						<button
							ref={flipControlRef}
							type="button"
							aria-controls={CARD_ID}
							className={cn(
								"inline-flex min-h-11 items-center rounded-full bg-card px-5 py-2 font-medium text-foreground text-sm",
								PRESSABLE_PILL_CLASS,
								"[@media(hover:hover)]:hover:bg-foreground/10",
								"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
							)}
							onClick={handleFlipToggle}
						>
							{flipLabel}
						</button>

						{showAttunedUpgrade ? (
							<Link
								href="/pricing#attuned"
								className={cn(
									"inline-flex h-11 items-center justify-center rounded-full bg-card px-6 font-medium text-foreground text-sm",
									PRESSABLE_PILL_CLASS,
									"[@media(hover:hover)]:hover:bg-card/80",
								)}
							>
								Upgrade to Attuned
							</Link>
						) : null}
						{showImmersedUpgrade ? (
							<Link
								href="/pricing#immersed"
								className={cn(
									"inline-flex h-11 items-center justify-center rounded-full bg-foreground px-6 font-medium text-background text-sm",
									PRESSABLE_PILL_CLASS,
									"[@media(hover:hover)]:hover:bg-foreground/90",
								)}
							>
								Upgrade to Immersed
							</Link>
						) : null}
					</div>
				</aside>
			</div>
		</div>
	);
}
