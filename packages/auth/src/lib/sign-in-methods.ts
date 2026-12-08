/**
 * Pure config helpers for the email-code and passkey sign-in methods
 * (piece 3 — `docs/superpowers/specs/2026-12-08-passkeys-email-code-design.md`).
 */

/** Email codes: 6 digits, 10 minutes, 3 tries (`emailOTP` options). */
export const EMAIL_SIGN_IN_CODE = {
	length: 6,
	expiresInSeconds: 10 * 60,
	allowedAttempts: 3,
} as const;

/** Only sign-in codes are emailed; other `emailOTP` types stay unused. */
export type EmailOtpType =
	| "sign-in"
	| "email-verification"
	| "forget-password"
	| "change-email";

export function shouldSendEmailOtp(type: EmailOtpType): boolean {
	return type === "sign-in";
}

export interface PasskeyRelyingParty {
	rpID: string;
	rpName: string;
	origin: string;
}

/**
 * WebAuthn relying party from the auth base URL (the web host — `/api/auth` is
 * served through it). Passkeys are bound to this hostname.
 */
export function passkeyRelyingParty(baseURL: string): PasskeyRelyingParty {
	const url = new URL(baseURL);
	return { rpID: url.hostname, rpName: "Sense", origin: url.origin };
}

/**
 * Extra paths for the "last used" hint. A code sign-in shares the **email**
 * row with password sign-in; Steam sign-in is **steam**; anything else falls
 * back to Better Auth's default.
 */
export function resolveExtraLoginMethod(
	path: string | undefined,
): string | null {
	if (path === "/sign-in/email-otp") return "email";
	// Steam returns to its own path (core owns `/callback/:id`).
	if (path === "/steam/callback") return "steam";
	return null;
}
