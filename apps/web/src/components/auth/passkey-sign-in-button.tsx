"use client";

import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
	isPasskeyAutofillSupported,
	isPasskeyCancelled,
	isPasskeySupported,
	passkeySignInErrorMessage,
} from "@/lib/passkey-support";

type Callbacks = {
	onSignedIn: () => void;
	onError: (message: string | null) => void;
};

/** Autofill errors worth showing — aborts and dismissals stay silent. */
const AUTOFILL_REPORTED_ERRORS = new Set([
	"PASSKEY_NOT_FOUND",
	"AUTHENTICATION_FAILED",
]);

/**
 * **Sign in with a passkey** text button. Rendered only after mount where the
 * browser supports WebAuthn (no hydration mismatch, nothing broken to tap).
 * Also starts passkey autofill so saved passkeys show in the email field.
 */
export function PasskeySignInButton({
	className,
	onSignedIn,
	onError,
}: {
	className?: string;
} & Callbacks) {
	const [isSupported, setIsSupported] = useState(false);
	const [isSigningIn, setIsSigningIn] = useState(false);
	// Latest callbacks for the one-shot autofill request.
	const callbacks = useRef<Callbacks>({ onSignedIn, onError });
	useEffect(() => {
		callbacks.current = { onSignedIn, onError };
	});

	useEffect(() => {
		if (!isPasskeySupported(window)) return;
		setIsSupported(true);
		let isActive = true;
		void (async () => {
			if (!(await isPasskeyAutofillSupported(window)) || !isActive) return;
			// Resolves only when the patron picks a passkey from autofill; a later
			// button press aborts it (reported as cancelled — ignored).
			const result = await authClient.signIn.passkey({ autoFill: true });
			if (!isActive) return;
			if (!result.error) {
				callbacks.current.onSignedIn();
				return;
			}
			const error = result.error as { code?: string };
			if (error.code && AUTOFILL_REPORTED_ERRORS.has(error.code)) {
				callbacks.current.onError(passkeySignInErrorMessage(error));
			}
		})();
		return () => {
			isActive = false;
		};
	}, []);

	if (!isSupported) return null;

	const signIn = async () => {
		onError(null);
		setIsSigningIn(true);
		const result = await authClient.signIn.passkey();
		setIsSigningIn(false);
		if (!result.error) {
			onSignedIn();
			return;
		}
		const error = result.error as { code?: string };
		if (!isPasskeyCancelled(error)) onError(passkeySignInErrorMessage(error));
	};

	return (
		<button
			aria-busy={isSigningIn || undefined}
			className={className}
			disabled={isSigningIn}
			onClick={signIn}
			type="button"
		>
			{isSigningIn ? "Waiting for passkey…" : "Sign in with a passkey"}
		</button>
	);
}
