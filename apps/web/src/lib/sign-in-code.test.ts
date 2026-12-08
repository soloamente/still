import { describe, expect, test } from "bun:test";

import {
	isCompleteSignInCode,
	RESEND_COOLDOWN_SECONDS,
	resendSecondsLeft,
	sanitizeSignInCode,
	sendSignInCodeErrorMessage,
	signInCodeErrorMessage,
} from "./sign-in-code";

describe("sanitizeSignInCode", () => {
	test("keeps digits from a pasted, spaced code", () => {
		expect(sanitizeSignInCode(" 482 913 ")).toBe("482913");
	});

	test("caps at six digits", () => {
		expect(sanitizeSignInCode("12345678")).toBe("123456");
	});

	test("drops letters", () => {
		expect(sanitizeSignInCode("4a8b2")).toBe("482");
	});
});

describe("isCompleteSignInCode", () => {
	test("needs exactly six digits", () => {
		expect(isCompleteSignInCode("482913")).toBe(true);
		expect(isCompleteSignInCode("48291")).toBe(false);
		expect(isCompleteSignInCode("48291a")).toBe(false);
	});
});

describe("resendSecondsLeft", () => {
	test("is 0 before anything was sent", () => {
		expect(resendSecondsLeft(null, 1_000)).toBe(0);
	});

	test("counts down from the cooldown", () => {
		expect(resendSecondsLeft(0, 0)).toBe(RESEND_COOLDOWN_SECONDS);
		expect(resendSecondsLeft(0, 10_400)).toBe(RESEND_COOLDOWN_SECONDS - 10);
		expect(resendSecondsLeft(0, 60_000)).toBe(0);
	});
});

describe("signInCodeErrorMessage", () => {
	test("maps each emailOTP error code", () => {
		expect(signInCodeErrorMessage({ code: "INVALID_OTP" })).toContain(
			"doesn't match",
		);
		expect(signInCodeErrorMessage({ code: "OTP_EXPIRED" })).toContain(
			"expired",
		);
		expect(signInCodeErrorMessage({ code: "TOO_MANY_ATTEMPTS" })).toContain(
			"Send a new one",
		);
	});

	test("rate limit wins over the code", () => {
		expect(
			signInCodeErrorMessage({ status: 429, code: "INVALID_OTP" }),
		).toContain("Wait a minute");
	});

	test("falls back to generic copy", () => {
		expect(signInCodeErrorMessage({})).toContain("couldn't sign you in");
		expect(sendSignInCodeErrorMessage({ status: 500 })).toContain(
			"couldn't send",
		);
	});
});
