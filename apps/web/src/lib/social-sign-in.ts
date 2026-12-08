/**
 * Social sign-in helpers for /sign-in and /sign-up. Ids mirror
 * `packages/auth/src/lib/social-providers.ts` (`GET /api/auth-providers`).
 */

export const SOCIAL_PROVIDER_IDS = [
	"google",
	"apple",
	"discord",
	"github",
	"twitch",
	"twitter",
	"steam",
] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDER_IDS)[number];

const PROVIDER_LABELS: Record<SocialProviderId, string> = {
	google: "Google",
	apple: "Apple",
	discord: "Discord",
	github: "GitHub",
	twitch: "Twitch",
	twitter: "X",
	steam: "Steam",
};

/** Full-width "Continue with X" buttons before the rest collapse to icons. */
const PRIMARY_PROVIDER_COUNT = 2;

export function socialProviderLabel(id: SocialProviderId): string {
	return PROVIDER_LABELS[id];
}

function isSocialProviderId(value: unknown): value is SocialProviderId {
	return (
		typeof value === "string" &&
		(SOCIAL_PROVIDER_IDS as readonly string[]).includes(value)
	);
}

/**
 * Steam sign-in only works for patrons who already connected Steam in Settings
 * (Steam shares no email), so it never appears on /sign-up.
 */
export function socialProvidersForMode(
	ids: SocialProviderId[],
	mode: "sign-in" | "sign-up",
): SocialProviderId[] {
	return mode === "sign-up" ? ids.filter((id) => id !== "steam") : ids;
}

/** Steam is a custom Better Auth endpoint, reached by a full-page navigation. */
export function steamSignInHref(redirectTo: string): string {
	return `/api/auth/sign-in/steam?callbackURL=${encodeURIComponent(redirectTo)}`;
}

/** Validates the `/api/auth-providers` payload; anything unexpected → no buttons. */
export function parseSocialProviderIds(payload: unknown): SocialProviderId[] {
	if (!payload || typeof payload !== "object") return [];
	const providers = (payload as { providers?: unknown }).providers;
	if (!Array.isArray(providers)) return [];
	return providers.filter(isSocialProviderId);
}

/**
 * Two full-width buttons, the rest as an icon row. With exactly three, all stay
 * full-width — a single lone icon reads as an afterthought.
 */
export function splitSocialProviders(ids: SocialProviderId[]): {
	primary: SocialProviderId[];
	secondary: SocialProviderId[];
} {
	if (ids.length <= PRIMARY_PROVIDER_COUNT + 1) {
		return { primary: ids, secondary: [] };
	}
	return {
		primary: ids.slice(0, PRIMARY_PROVIDER_COUNT),
		secondary: ids.slice(PRIMARY_PROVIDER_COUNT),
	};
}

/** Better Auth `?error=` codes from the OAuth callback → patron-facing copy. */
const ERROR_MESSAGES: Record<string, string> = {
	access_denied: "Sign-in was cancelled. Try again whenever you're ready.",
	account_not_linked:
		"An account already uses this email. Sign in with your password, then connect this provider from Settings.",
	unable_to_link_account:
		"An account already uses this email. Sign in with your password, then connect this provider from Settings.",
	email_not_found:
		"That provider didn't share an email address. Try another way to sign in.",
	state_mismatch: "That sign-in took too long. Please try again.",
	please_restart_the_process: "That sign-in took too long. Please try again.",
	steam_not_linked:
		"No Sense account is connected to this Steam account. Sign in another way, then connect Steam in Settings → Games.",
	steam_failed: "Steam sign-in didn't work. Try again.",
};

const GENERIC_ERROR =
	"Couldn't sign you in with that account. Please try again.";

export function socialSignInErrorMessage(
	code: string | null | undefined,
): string | null {
	if (!code) return null;
	return ERROR_MESSAGES[code.toLowerCase()] ?? GENERIC_ERROR;
}
