import {
	type SignInProviderId,
	SOCIAL_PROVIDER_ORDER,
	signInProviderIds,
} from "@still/auth/lib/social-providers";

const PROVIDER_ORDER: readonly SignInProviderId[] = signInProviderIds(
	SOCIAL_PROVIDER_ORDER,
);

export type SignInMethodTile = {
	id: SignInProviderId;
	/** ISO date when linked, `null` when not linked. */
	linkedAt: string | null;
	/** True only when linked and at least one other way in remains. */
	canRemove: boolean;
};

export type SignInMethodsSummary = {
	providers: SignInMethodTile[];
	hasPassword: boolean;
	passkeyCount: number;
};

export type SignInMethodsInput = {
	/** Providers with keys on this server (`enabledSignInProviders()`). */
	configured: readonly SignInProviderId[];
	/** Better Auth `account` rows for the patron (`credential` = password). */
	accounts: readonly { providerId: string; createdAt: Date }[];
	steamLinkedAt: Date | null;
	passkeyCount: number;
};

function isOfferedProvider(id: string): id is SignInProviderId {
	return (PROVIDER_ORDER as readonly string[]).includes(id);
}

/** Builds the sign-in logo grid; `canRemove` stops a patron unlinking their last way in and locking themselves out. */
export function summarizeSignInMethods(
	input: SignInMethodsInput,
): SignInMethodsSummary {
	const linked = new Map<SignInProviderId, Date>();
	for (const account of input.accounts) {
		if (isOfferedProvider(account.providerId))
			linked.set(account.providerId, account.createdAt);
	}
	if (input.steamLinkedAt) linked.set("steam", input.steamLinkedAt);

	const hasPassword = input.accounts.some((a) => a.providerId === "credential");
	const waysIn = linked.size + (hasPassword ? 1 : 0) + input.passkeyCount;
	// Better Auth's unlink refuses the last `account` row (no `allowUnlinkingAll`);
	// Steam lives in its own table and is unlinked through our API instead.
	const canUnlinkAccountRow = input.accounts.length > 1;
	const removable = (id: SignInProviderId) =>
		waysIn > 1 && (id === "steam" || canUnlinkAccountRow);

	const isConfigured = (id: SignInProviderId) => input.configured.includes(id);
	const ordered = [
		...PROVIDER_ORDER.filter(isConfigured),
		...PROVIDER_ORDER.filter((id) => !isConfigured(id) && linked.has(id)),
	];

	return {
		hasPassword,
		passkeyCount: input.passkeyCount,
		providers: ordered.map((id) => {
			const at = linked.get(id) ?? null;
			return {
				id,
				linkedAt: at ? at.toISOString() : null,
				canRemove: at !== null && removable(id),
			};
		}),
	};
}
