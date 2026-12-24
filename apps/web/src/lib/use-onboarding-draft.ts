"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
	clearOnboardingDraft,
	emptyOnboardingDraft,
	type OnboardingDraft,
	readOnboardingDraft,
	writeOnboardingDraft,
} from "@/lib/onboarding-draft";
import type { OnboardingStep } from "@/lib/onboarding-title";

const SAVE_DELAY_MS = 250;
const AFTER_PROFILE: readonly OnboardingStep[] = ["verify", "people", "reveal"];

/** Where a returning person lands, given what the server already has. */
export function resumeOnboardingDraft(
	saved: OnboardingDraft | null,
	initial: { displayName: string; handle: string },
): OnboardingDraft {
	if (!saved) return emptyOnboardingDraft(initial);
	const isProfileSaved = initial.handle.length > 0;
	const step =
		AFTER_PROFILE.includes(saved.step) && !isProfileSaved
			? "profile"
			: // People are loaded on the way in, so they can't be resumed.
				saved.step === "people"
				? "reveal"
				: saved.step;
	return { ...saved, step };
}

/**
 * The setup's answers, kept in this browser so a refresh loses nothing.
 * `draft` is null until storage has been read.
 */
export function useOnboardingDraft(
	userId: string,
	initial: { displayName: string; handle: string },
) {
	const [draft, setDraft] = useState<OnboardingDraft | null>(null);
	const isCleared = useRef(false);
	const initialRef = useRef(initial);

	useEffect(() => {
		setDraft(
			resumeOnboardingDraft(readOnboardingDraft(userId), initialRef.current),
		);
	}, [userId]);

	useEffect(() => {
		if (!draft) return;
		const save = () => {
			if (!isCleared.current) writeOnboardingDraft(userId, draft);
		};
		const timer = setTimeout(save, SAVE_DELAY_MS);
		// A refresh inside the delay would lose the last answer.
		window.addEventListener("pagehide", save);
		return () => {
			clearTimeout(timer);
			window.removeEventListener("pagehide", save);
		};
	}, [draft, userId]);

	const update = useCallback(
		(change: (current: OnboardingDraft) => Partial<OnboardingDraft>) => {
			setDraft((current) =>
				current ? { ...current, ...change(current) } : current,
			);
		},
		[],
	);

	const clear = useCallback(() => {
		isCleared.current = true;
		clearOnboardingDraft(userId);
	}, [userId]);

	return { draft, update, clear };
}
