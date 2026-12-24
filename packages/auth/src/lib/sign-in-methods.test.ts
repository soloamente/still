import { describe, expect, test } from "bun:test";
import { SIGN_IN_CODE_EXPIRES_MINUTES } from "../emails/sign-in-code";
import {
	EMAIL_SIGN_IN_CODE,
	isBlockedEmailChange,
	passkeyRelyingParty,
	resolveExtraLoginMethod,
	shouldSendEmailOtp,
} from "./sign-in-methods";

describe("passkeyRelyingParty", () => {
	test("uses the hostname as rpID and the origin without a trailing slash", () => {
		expect(passkeyRelyingParty("https://sense.fans/")).toEqual({
			rpID: "sense.fans",
			rpName: "Sense",
			origin: "https://sense.fans",
		});
	});

	test("keeps the port in the origin for local dev", () => {
		const rp = passkeyRelyingParty("http://localhost:3001");
		expect(rp.rpID).toBe("localhost");
		expect(rp.origin).toBe("http://localhost:3001");
	});
});

describe("shouldSendEmailOtp", () => {
	test("sends codes for signing in and confirming an address", () => {
		expect(shouldSendEmailOtp("sign-in")).toBe(true);
		expect(shouldSendEmailOtp("forget-password")).toBe(false);
		expect(shouldSendEmailOtp("email-verification")).toBe(true);
		expect(shouldSendEmailOtp("change-email")).toBe(true);
	});
});

describe("isBlockedEmailChange", () => {
	test("an unconfirmed address can be corrected", () => {
		expect(isBlockedEmailChange("/email-otp/change-email", false)).toBe(false);
	});

	test("a confirmed address can't be moved with a code", () => {
		expect(isBlockedEmailChange("/email-otp/change-email", true)).toBe(true);
		expect(isBlockedEmailChange("/email-otp/request-email-change", true)).toBe(
			true,
		);
	});

	test("leaves every other path alone", () => {
		expect(isBlockedEmailChange("/sign-in/email-otp", true)).toBe(false);
		expect(isBlockedEmailChange(undefined, true)).toBe(false);
	});
});

describe("resolveExtraLoginMethod", () => {
	test("maps a code sign-in to the email hint", () => {
		expect(resolveExtraLoginMethod("/sign-in/email-otp")).toBe("email");
	});

	test("maps the Steam return path to the steam hint", () => {
		expect(resolveExtraLoginMethod("/steam/callback")).toBe("steam");
	});

	test("leaves other paths to Better Auth's default", () => {
		expect(resolveExtraLoginMethod("/sign-in/email")).toBeNull();
		expect(resolveExtraLoginMethod(undefined)).toBeNull();
	});
});

test("email copy matches the code lifetime", () => {
	expect(EMAIL_SIGN_IN_CODE.expiresInSeconds).toBe(
		SIGN_IN_CODE_EXPIRES_MINUTES * 60,
	);
});
