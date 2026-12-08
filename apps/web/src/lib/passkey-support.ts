/**
 * Browser passkey (WebAuthn) support checks. Controls stay hidden where the
 * browser can't create or use passkeys.
 */

interface PasskeyWindow {
	PublicKeyCredential?: {
		isConditionalMediationAvailable?: () => Promise<boolean>;
	};
	isSecureContext?: boolean;
}

/** WebAuthn exists and the page is a secure context (https or localhost). */
export function isPasskeySupported(win: PasskeyWindow | undefined): boolean {
	return Boolean(win?.PublicKeyCredential) && win?.isSecureContext !== false;
}

/** Saved passkeys can show in the email field's autofill (conditional UI). */
export async function isPasskeyAutofillSupported(
	win: PasskeyWindow | undefined,
): Promise<boolean> {
	if (!isPasskeySupported(win)) return false;
	const check = win?.PublicKeyCredential?.isConditionalMediationAvailable;
	if (typeof check !== "function") return false;
	try {
		return await check.call(win?.PublicKeyCredential);
	} catch {
		return false;
	}
}

interface PasskeyClientError {
	code?: string;
	message?: string;
}

/** True when the patron dismissed the browser prompt — no error to show. */
export function isPasskeyCancelled(error: PasskeyClientError): boolean {
	return (
		error.code === "AUTH_CANCELLED" || error.code === "REGISTRATION_CANCELLED"
	);
}

export function passkeySignInErrorMessage(error: PasskeyClientError): string {
	if (error.code === "PASSKEY_NOT_FOUND") {
		return "That passkey isn't linked to a Sense account. Sign in another way, then add it in Settings.";
	}
	return "We couldn't sign you in with a passkey. Try again or use another way.";
}

export function addPasskeyErrorMessage(error: PasskeyClientError): string {
	if (error.code === "PREVIOUSLY_REGISTERED") {
		return "This device already has a passkey for your account.";
	}
	return "We couldn't add that passkey. Try again.";
}

/** Friendly default name for a new passkey, from the browser's user agent. */
export function defaultPasskeyName(userAgent: string): string {
	if (/iPhone/i.test(userAgent)) return "iPhone";
	if (/iPad/i.test(userAgent)) return "iPad";
	if (/Android/i.test(userAgent)) return "Android";
	if (/Macintosh|Mac OS X/i.test(userAgent)) return "Mac";
	if (/Windows/i.test(userAgent)) return "Windows";
	if (/CrOS/i.test(userAgent)) return "Chromebook";
	if (/Linux/i.test(userAgent)) return "Linux";
	return "Passkey";
}
