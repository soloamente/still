import { describe, expect, test } from "bun:test";

import {
	guessOnboardingRegion,
	onboardingHandleIdeas,
	onboardingNamePrefill,
} from "@/lib/onboarding-profile-prefill";

describe("onboardingNamePrefill", () => {
	test("never prefills a name made from the email address", () => {
		expect(
			onboardingNamePrefill({
				profileName: null,
				accountName: "Jane doe91",
				email: "jane.doe91@example.com",
			}),
		).toBe("");
	});

	test("keeps a real name from a social account, and a saved one first", () => {
		const base = { accountName: "Jane Doe", email: "jd@example.com" };
		expect(onboardingNamePrefill({ ...base, profileName: null })).toBe(
			"Jane Doe",
		);
		expect(onboardingNamePrefill({ ...base, profileName: "Janey" })).toBe(
			"Janey",
		);
	});
});

describe("onboardingHandleIdeas", () => {
	test("starts short and drops accents", () => {
		expect(onboardingHandleIdeas("Zoë Núñez")).toEqual([
			"zoe",
			"zoenunez",
			"zoe.nunez",
			"zoen",
			"itszoe",
			"zoe.watches",
		]);
	});

	test("gives nothing for a name with no latin letters", () => {
		expect(onboardingHandleIdeas("宮崎")).toEqual([]);
	});

	test("only offers handles the server accepts", () => {
		for (const idea of onboardingHandleIdeas(
			"Maximiliano Bartholomew Featherstonehaugh",
		)) {
			expect(idea).toMatch(/^[a-z0-9._-]{2,24}$/);
		}
	});
});

describe("guessOnboardingRegion", () => {
	test("trusts the clock over the browser language", () => {
		expect(guessOnboardingRegion("Europe/Rome", ["en-US"])).toBe("IT");
	});

	test("falls back to the language, then to nothing", () => {
		expect(guessOnboardingRegion("Etc/UTC", ["fr", "fr-CA"])).toBe("CA");
		expect(guessOnboardingRegion(undefined, ["en"])).toBeNull();
	});
});
