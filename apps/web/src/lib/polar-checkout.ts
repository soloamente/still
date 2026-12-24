import { authClient } from "@/lib/auth-client";
import { fetchCheckoutDiscountClient } from "@/lib/fetch-checkout-discount-client";

export { canManagePolarBilling } from "@/lib/polar-billing";

/*
 * The auth client returns a failure instead of throwing it, so both check for
 * one: otherwise the button would just stop loading and say nothing.
 */

/** Open Polar customer portal — upgrades, downgrades, and billing interval changes. */
export async function openPolarCustomerPortal(): Promise<void> {
	const { error } = await authClient.customer.portal();
	if (error) throw new Error("Couldn't open billing. Try again.");
}

/** Open Polar checkout — auto-applies referral discount when eligible. */
export async function startPolarCheckout(slug: string): Promise<void> {
	const { discountId } = await fetchCheckoutDiscountClient();
	const { error } = await authClient.checkout({
		slug,
		...(discountId ? { discountId } : {}),
	});
	if (error) throw new Error("Couldn't open checkout. Try again.");
}
