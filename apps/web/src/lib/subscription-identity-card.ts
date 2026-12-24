import type { PlanTierId } from "@still/plans";

/** Patron-facing tier names for billing + identity copy. */
export const SUBSCRIPTION_TIER_LABELS: Record<PlanTierId, string> = {
	still: "Still",
	attuned: "Attuned",
	immersed: "Immersed",
	devoted: "Devoted",
};

export const SUBSCRIPTION_TIER_TAGLINES: Record<PlanTierId, string> = {
	still: "Log, rate and share everything you watch and play",
	attuned: "See the patterns in what you watch",
	immersed: "Make Sense look like you, and compare tastes",
	devoted: "Thank you for supporting Sense",
};

export type SubscriptionBillingStatus =
	| "active"
	| "past_due"
	| "canceled"
	| null;

export function subscriptionStatusBadgeCopy(
	status: SubscriptionBillingStatus,
): {
	label: string;
	className: string;
} {
	switch (status) {
		case "active":
			return {
				label: "Active",
				className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
			};
		case "past_due":
			return {
				label: "Payment issue",
				className: "bg-desert-orange/15 text-desert-orange",
			};
		case "canceled":
			return {
				label: "Canceled",
				className: "bg-muted text-muted-foreground",
			};
		case null:
			return {
				label: "Free",
				className: "bg-background text-muted-foreground",
			};
		default: {
			const _exhaustive: never = status;
			return _exhaustive;
		}
	}
}

export function formatSubscriptionBillingInterval(
	interval: "month" | "year" | null | undefined,
): string | null {
	if (interval === "month") return "Monthly billing";
	if (interval === "year") return "Annual billing";
	return null;
}
