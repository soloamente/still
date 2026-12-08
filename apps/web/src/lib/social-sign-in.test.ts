import { describe, expect, test } from "bun:test";
import {
	parseSocialProviderIds,
	socialProviderLabel,
	socialProvidersForMode,
	socialSignInErrorMessage,
	splitSocialProviders,
	steamSignInHref,
} from "./social-sign-in";

describe("socialProvidersForMode", () => {
	test("keeps Steam on sign-in", () => {
		expect(socialProvidersForMode(["google", "steam"], "sign-in")).toEqual([
			"google",
			"steam",
		]);
	});

	test("drops Steam on sign-up, since it can only sign in linked accounts", () => {
		expect(socialProvidersForMode(["google", "steam"], "sign-up")).toEqual([
			"google",
		]);
	});
});

describe("steamSignInHref", () => {
	test("points at the Better Auth Steam endpoint with an encoded return path", () => {
		expect(steamSignInHref("/movies/1?tab=about")).toBe(
			"/api/auth/sign-in/steam?callbackURL=%2Fmovies%2F1%3Ftab%3Dabout",
		);
	});
});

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

describe("Steam sign-in errors", () => {
	test("explains a Steam account with no connected Sense account", () => {
		expect(socialSignInErrorMessage("steam_not_linked")).toMatch(
			/connect Steam in Settings → Games/,
		);
	});

	test("explains a failed Steam round trip", () => {
		expect(socialSignInErrorMessage("steam_failed")).toBe(
			"Steam sign-in didn't work. Try again.",
		);
	});
});
