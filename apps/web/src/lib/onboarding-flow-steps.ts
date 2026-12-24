import type { OnboardingStep } from "./onboarding-title";

/** The beats people see. Import belongs to the first, verify to the profile. */
export const ONBOARDING_BEATS = [
	{ step: "interests", label: "What you're into" },
	{ step: "rate", label: "Your ratings" },
	{ step: "profile", label: "Your profile" },
	{ step: "people", label: "People like you" },
	{ step: "reveal", label: "All set" },
] as const satisfies readonly { step: OnboardingStep; label: string }[];

export function onboardingBeatIndex(step: OnboardingStep): number {
	const beat =
		step === "import" ? "interests" : step === "verify" ? "profile" : step;
	return ONBOARDING_BEATS.findIndex((entry) => entry.step === beat);
}

/**
 * The step to show. Nothing past the profile opens until the email is
 * confirmed, whatever an older saved draft says.
 */
export function openOnboardingStep(
	step: OnboardingStep,
	{ isVerified }: { isVerified: boolean },
): OnboardingStep {
	const isPastProfile = step === "people" || step === "reveal";
	return isPastProfile && !isVerified ? "verify" : step;
}

/** Where Back goes. Once the profile is saved there is no way back into setup. */
export function previousOnboardingStep(
	step: OnboardingStep,
	{ hasInterests }: { hasInterests: boolean },
): OnboardingStep | null {
	switch (step) {
		case "import":
			return "interests";
		case "rate":
			return "interests";
		case "profile":
			return hasInterests ? "rate" : "interests";
		case "interests":
		case "verify":
		case "people":
		case "reveal":
			return null;
	}
}
