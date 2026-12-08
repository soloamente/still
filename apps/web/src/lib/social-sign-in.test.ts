import { describe, expect, test } from "bun:test";
import {
	parseSocialProviderIds,
	socialProviderLabel,
	socialSignInErrorMessage,
	splitSocialProviders,
} from "./social-sign-in";

describe("parseSocialProviderIds", () => {
	test("keeps known ids in order and drops unknown or malformed entries", () => {
		expect(
			parseSocialProviderIds({
				providers: ["google", "myspace", "discord", 3],
			}),
		).toEqual(["google", "discord"]);
	});

	test("returns [] for anything that isn't the expected shape", () => {
		expect(parseSocialProviderIds(null)).toEqual([]);
		expect(parseSocialProviderIds({ providers: "google" })).toEqual([]);
	});
});

describe("splitSocialProviders", () => {
	test("first two are full-width, the rest are icon buttons", () => {
		expect(
			splitSocialProviders(["google", "apple", "discord", "github"]),
		).toEqual({
			primary: ["google", "apple"],
			secondary: ["discord", "github"],
		});
	});

	test("three providers stay full-width instead of leaving one lone icon", () => {
		expect(splitSocialProviders(["google", "apple", "discord"])).toEqual({
			primary: ["google", "apple", "discord"],
			secondary: [],
		});
	});
});

describe("socialProviderLabel", () => {
	test("uses the brand's current name", () => {
		expect(socialProviderLabel("twitter")).toBe("X");
		expect(socialProviderLabel("github")).toBe("GitHub");
	});
});

describe("socialSignInErrorMessage", () => {
	test("explains a declined consent screen", () => {
		expect(socialSignInErrorMessage("access_denied")).toBe(
			"Sign-in was cancelled. Try again whenever you're ready.",
		);
	});

	test("explains an account that needs linking from Settings", () => {
		expect(socialSignInErrorMessage("account_not_linked")).toMatch(
			/already uses this email/,
		);
	});

	test("falls back to a generic message for unknown codes", () => {
		expect(socialSignInErrorMessage("something_odd")).toBe(
			"Couldn't sign you in with that account. Please try again.",
		);
	});

	test("returns null when there is no error", () => {
		expect(socialSignInErrorMessage(undefined)).toBeNull();
	});
});
