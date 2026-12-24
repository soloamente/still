import { describe, expect, test } from "bun:test";

import {
	onboardingBeatIndex,
	openOnboardingStep,
	previousOnboardingStep,
} from "@/lib/onboarding-flow-steps";

describe("onboardingBeatIndex", () => {
	test("import and verify share a beat with the step they belong to", () => {
		expect(onboardingBeatIndex("import")).toBe(
			onboardingBeatIndex("interests"),
		);
		expect(onboardingBeatIndex("verify")).toBe(onboardingBeatIndex("profile"));
	});

	test("moves forward through the flow", () => {
		expect(
			(["interests", "rate", "profile", "people", "reveal"] as const).map(
				onboardingBeatIndex,
			),
		).toEqual([0, 1, 2, 3, 4]);
	});
});

describe("openOnboardingStep", () => {
	test("nothing past the profile opens without a confirmed email", () => {
		for (const step of ["people", "reveal"] as const) {
			expect(openOnboardingStep(step, { isVerified: false })).toBe("verify");
			expect(openOnboardingStep(step, { isVerified: true })).toBe(step);
		}
	});

	test("earlier steps never wait for it", () => {
		for (const step of ["interests", "import", "rate", "profile"] as const) {
			expect(openOnboardingStep(step, { isVerified: false })).toBe(step);
		}
	});
});

describe("previousOnboardingStep", () => {
	test("profile goes back to rating, or to interests when none were picked", () => {
		expect(previousOnboardingStep("profile", { hasInterests: true })).toBe(
			"rate",
		);
		expect(previousOnboardingStep("profile", { hasInterests: false })).toBe(
			"interests",
		);
	});

	test("nothing goes back once the profile is saved", () => {
		for (const step of ["verify", "people", "reveal"] as const) {
			expect(previousOnboardingStep(step, { hasInterests: true })).toBeNull();
		}
	});
});
