import { z } from "zod";

import {
	ONBOARDING_KINDS,
	type OnboardingDecision,
	type OnboardingKind,
	type OnboardingStep,
} from "./onboarding-title";

const kindSchema = z.enum(["movie", "tv", "game"]);

const draftSchema = z.object({
	version: z.literal(1),
	step: z.enum([
		"interests",
		"import",
		"rate",
		"profile",
		"verify",
		"people",
		"reveal",
	]),
	interests: z.array(kindSchema),
	decisions: z.array(
		z.object({
			title: z.object({
				kind: kindSchema,
				id: z.number().int().positive(),
				title: z.string(),
				year: z.number().nullable(),
				posterUrl: z.string(),
				genres: z.array(z.string()),
			}),
			rating: z.number().min(0).max(10).nullable(),
			liked: z.boolean(),
		}),
	),
	displayName: z.string(),
	handle: z.string(),
	region: z.string().nullable(),
	hasImported: z.boolean(),
	headline: z.string().nullable(),
});

export type OnboardingDraft = {
	version: 1;
	step: OnboardingStep;
	interests: OnboardingKind[];
	decisions: OnboardingDecision[];
	displayName: string;
	handle: string;
	region: string | null;
	hasImported: boolean;
	headline: string | null;
};

function storageKey(userId: string): string {
	return `still:onboarding:v4:${userId}`;
}

/** Anything that is not exactly a draft is dropped, never half used. */
export function parseOnboardingDraft(
	raw: string | null,
): OnboardingDraft | null {
	if (!raw) return null;
	try {
		const parsed = draftSchema.safeParse(JSON.parse(raw));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

export function readOnboardingDraft(userId: string): OnboardingDraft | null {
	try {
		return parseOnboardingDraft(localStorage.getItem(storageKey(userId)));
	} catch {
		// Storage can be blocked. Setup still works, it just can't resume.
		return null;
	}
}

export function writeOnboardingDraft(
	userId: string,
	draft: OnboardingDraft,
): void {
	try {
		localStorage.setItem(storageKey(userId), JSON.stringify(draft));
	} catch {
		// Same as above.
	}
}

export function clearOnboardingDraft(userId: string): void {
	try {
		localStorage.removeItem(storageKey(userId));
	} catch {
		// Same as above.
	}
}

export function emptyOnboardingDraft(initial: {
	displayName: string;
	handle: string;
}): OnboardingDraft {
	return {
		version: 1,
		step: "interests",
		interests: [],
		decisions: [],
		displayName: initial.displayName,
		handle: initial.handle,
		region: null,
		hasImported: false,
		headline: null,
	};
}

export function toggleOnboardingInterest(
	interests: readonly OnboardingKind[],
	kind: OnboardingKind,
): OnboardingKind[] {
	return ONBOARDING_KINDS.filter((entry) =>
		entry === kind ? !interests.includes(kind) : interests.includes(entry),
	);
}
