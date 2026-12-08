/**
 * Email sign-in code helpers (piece 3 — `2026-12-08-passkeys-email-code-design.md`).
 * Pure so the code step and its tests share one source of truth.
 */

/** Digits in a sign-in code — matches the server's `emailOTP({ otpLength })`. */
export const SIGN_IN_CODE_LENGTH = 6;

/** Seconds before **Resend code** unlocks again. */
export const RESEND_COOLDOWN_SECONDS = 30;

/** Keep digits only, capped at the code length (paste-friendly: "482 913" → "482913"). */
export function sanitizeSignInCode(raw: string): string {
	return raw.replace(/\D/g, "").slice(0, SIGN_IN_CODE_LENGTH);
}

export function isCompleteSignInCode(code: string): boolean {
	return new RegExp(`^\\d{${SIGN_IN_CODE_LENGTH}}$`).test(code);
}

/** Whole seconds left on the resend cooldown (0 when it can be sent again). */
export function resendSecondsLeft(
	sentAtMs: number | null,
	nowMs: number,
): number {
	if (sentAtMs === null) return 0;
	const elapsed = Math.floor((nowMs - sentAtMs) / 1000);
	return Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed);
}

interface AuthClientError {
	code?: string;
	status?: number;
	message?: string;
}

/** Calm, specific copy for Better Auth `emailOTP` errors. */
export function signInCodeErrorMessage(error: AuthClientError): string {
	if (error.status === 429) {
		return "Too many tries. Wait a minute, then try again.";
	}
	switch (error.code) {
		case "INVALID_OTP":
			return "That code doesn't match. Check the email and try again.";
		case "OTP_EXPIRED":
			return "That code has expired. Send a new one.";
		case "TOO_MANY_ATTEMPTS":
			return "Too many wrong codes. Send a new one.";
		default:
			return "We couldn't sign you in with that code. Try again.";
	}
}

/** Copy when sending the code fails. */
export function sendSignInCodeErrorMessage(error: AuthClientError): string {
	if (error.status === 429) {
		return "Too many codes sent. Wait a minute, then try again.";
	}
	return "We couldn't send a code right now. Try again.";
}
