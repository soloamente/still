import { describe, expect, test } from "bun:test";

import { emptyOnboardingDraft } from "@/lib/onboarding-draft";
import { resumeOnboardingDraft } from "@/lib/use-onboarding-draft";

const blank = { displayName: "", handle: "" };
const draft = emptyOnboardingDraft({ displayName: "Ada", handle: "ada" });

describe("resumeOnboardingDraft", () => {
	test("starts at the beginning without a draft", () => {
		expect(resumeOnboardingDraft(null, blank).step).toBe("interests");
	});

	test("returns to the step that was open", () => {
		expect(resumeOnboardingDraft({ ...draft, step: "rate" }, blank).step).toBe(
			"rate",
		);
	});

	test("never skips the profile when the server has none", () => {
		for (const step of ["verify", "people", "reveal"] as const) {
			expect(resumeOnboardingDraft({ ...draft, step }, blank).step).toBe(
				"profile",
			);
		}
	});

	test("goes on to the reveal when people were already loaded once", () => {
		expect(
			resumeOnboardingDraft(
				{ ...draft, step: "people" },
				{ displayName: "Ada", handle: "ada" },
			).step,
		).toBe("reveal");
	});
});
