import { describe, expect, test } from "bun:test";

import {
	addPasskeyErrorMessage,
	defaultPasskeyName,
	isPasskeyAutofillSupported,
	isPasskeyCancelled,
	isPasskeySupported,
	passkeySignInErrorMessage,
} from "./passkey-support";

describe("isPasskeySupported", () => {
	test("needs WebAuthn in a secure context", () => {
		expect(
			isPasskeySupported({ PublicKeyCredential: {}, isSecureContext: true }),
		).toBe(true);
		expect(
			isPasskeySupported({ PublicKeyCredential: {}, isSecureContext: false }),
		).toBe(false);
		expect(isPasskeySupported({ isSecureContext: true })).toBe(false);
		expect(isPasskeySupported(undefined)).toBe(false);
	});
});

describe("isPasskeyAutofillSupported", () => {
	test("uses the browser's conditional mediation check", async () => {
		const win = {
			isSecureContext: true,
			PublicKeyCredential: {
				isConditionalMediationAvailable: async () => true,
			},
		};
		expect(await isPasskeyAutofillSupported(win)).toBe(true);
	});

	test("is false when the check is missing or throws", async () => {
		expect(
			await isPasskeyAutofillSupported({
				isSecureContext: true,
				PublicKeyCredential: {},
			}),
		).toBe(false);
		expect(
			await isPasskeyAutofillSupported({
				isSecureContext: true,
				PublicKeyCredential: {
					isConditionalMediationAvailable: async () => {
						throw new Error("nope");
					},
				},
			}),
		).toBe(false);
	});
});

describe("passkey errors", () => {
	test("a dismissed prompt counts as cancelled", () => {
		expect(isPasskeyCancelled({ code: "AUTH_CANCELLED" })).toBe(true);
		expect(isPasskeyCancelled({ code: "REGISTRATION_CANCELLED" })).toBe(true);
		expect(isPasskeyCancelled({ code: "AUTHENTICATION_FAILED" })).toBe(false);
	});

	test("maps known codes to plain copy", () => {
		expect(passkeySignInErrorMessage({ code: "PASSKEY_NOT_FOUND" })).toContain(
			"isn't linked",
		);
		expect(addPasskeyErrorMessage({ code: "PREVIOUSLY_REGISTERED" })).toContain(
			"already has a passkey",
		);
		expect(passkeySignInErrorMessage({})).toContain("Try again");
	});
});

describe("defaultPasskeyName", () => {
	test("names common devices", () => {
		expect(
			defaultPasskeyName(
				"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
			),
		).toBe("iPhone");
		expect(
			defaultPasskeyName("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
		).toBe("Windows");
		expect(
			defaultPasskeyName("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)"),
		).toBe("Mac");
		expect(defaultPasskeyName("Mozilla/5.0 (Linux; Android 15)")).toBe(
			"Android",
		);
	});

	test("falls back to Passkey", () => {
		expect(defaultPasskeyName("")).toBe("Passkey");
	});
});
