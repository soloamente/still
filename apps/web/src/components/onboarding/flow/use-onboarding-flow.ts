"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { errorCopy } from "@/lib/error-copy";
import type {
	OnboardingActions,
	OnboardingPerson,
} from "@/lib/onboarding-actions";
import { toggleOnboardingInterest } from "@/lib/onboarding-draft";
import {
	openOnboardingStep,
	previousOnboardingStep,
} from "@/lib/onboarding-flow-steps";
import type { OnboardingImportLiveSource } from "@/lib/onboarding-import-queue";
import {
	guessOnboardingRegion,
	onboardingNamePrefill,
} from "@/lib/onboarding-profile-prefill";
import {
	isOnboardingRating,
	type OnboardingDeck,
	type OnboardingKind,
	type OnboardingStep,
} from "@/lib/onboarding-title";
import { toast } from "@/lib/toast";
import { useOnboardingDraft } from "@/lib/use-onboarding-draft";

export type OnboardingAccount = {
	userId: string;
	email: string;
	isEmailVerified: boolean;
	accountName: string | null;
	profileName: string | null;
	handle: string;
	imageUrl: string | null;
	isPro: boolean;
};

const PEOPLE_WAIT_MS = 5000;
const SOURCE_KIND: Record<OnboardingImportLiveSource, OnboardingKind> = {
	letterboxd: "movie",
	anilist: "tv",
};

function useDeck(loadDeck: OnboardingActions["loadDeck"]) {
	const [deck, setDeck] = useState<OnboardingDeck | null>(null);
	const [hasFailed, setHasFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` runs it again.
	useEffect(() => {
		const abort = new AbortController();
		setHasFailed(false);
		loadDeck(abort.signal).then(setDeck, () => {
			if (!abort.signal.aborted) setHasFailed(true);
		});
		return () => abort.abort();
	}, [attempt, loadDeck]);
	const retry = useCallback(() => setAttempt((n) => n + 1), []);
	return { deck, hasFailed, retry };
}

/** People are a bonus: slow or failed means the step is left out. */
async function loadPeopleInTime(
	loadPeople: OnboardingActions["loadPeople"],
): Promise<OnboardingPerson[]> {
	const tooSlow = new Promise<OnboardingPerson[]>((resolve) =>
		setTimeout(() => resolve([]), PEOPLE_WAIT_MS),
	);
	return Promise.race([loadPeople().catch(() => []), tooSlow]);
}

function usePortrait(savedUrl: string | null) {
	const [portrait, setPortrait] = useState<{ file: File; url: string } | null>(
		null,
	);
	const [isUploaded, setIsUploaded] = useState(false);
	useEffect(
		() => () => {
			if (portrait) URL.revokeObjectURL(portrait.url);
		},
		[portrait],
	);
	const pick = useCallback((file: File) => {
		setPortrait({ file, url: URL.createObjectURL(file) });
		setIsUploaded(false);
	}, []);
	return {
		url: portrait?.url ?? savedUrl,
		pending: isUploaded ? null : (portrait?.file ?? null),
		pick,
		markUploaded: () => setIsUploaded(true),
	};
}

/** Order of the setup, and what is saved at each point. */
export function useOnboardingFlow({
	account,
	actions,
	homeHref,
}: {
	account: OnboardingAccount;
	actions: OnboardingActions;
	homeHref: string;
}) {
	const router = useRouter();
	const { draft, update, clear } = useOnboardingDraft(account.userId, {
		displayName: onboardingNamePrefill(account),
		handle: account.handle,
	});
	const deck = useDeck(actions.loadDeck);
	const portrait = usePortrait(account.imageUrl);
	const [savedHandle, setSavedHandle] = useState(account.handle);
	const [isVerified, setIsVerified] = useState(account.isEmailVerified);
	const [importSource, setImportSource] =
		useState<OnboardingImportLiveSource>("letterboxd");
	const [people, setPeople] = useState<OnboardingPerson[]>([]);
	/** "Skip for now": save what there is, then go straight in. */
	const [isSkipping, setIsSkipping] = useState(false);
	const [isBusy, setIsBusy] = useState(false);

	const goTo = useCallback(
		(step: OnboardingStep) => update(() => ({ step })),
		[update],
	);

	// A guess from the clock, until they choose.
	const needsRegion = draft != null && draft.region == null;
	useEffect(() => {
		if (!needsRegion) return;
		const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
		const region = guessOnboardingRegion(timeZone, navigator.languages);
		if (region) update(() => ({ region }));
	}, [needsRegion, update]);

	const run = useCallback(
		async (work: () => Promise<void>, fallback: string) => {
			setIsBusy(true);
			try {
				await work();
			} catch (error) {
				toast.error(errorCopy(error, fallback));
			} finally {
				setIsBusy(false);
			}
		},
		[],
	);

	const ratings = draft?.decisions.filter(isOnboardingRating) ?? [];

	async function leave(href: string) {
		await actions.finish();
		clear();
		router.replace(href as never);
		router.refresh();
	}

	async function saveRatingsAndMoveOn() {
		if (ratings.length > 0) {
			const { headline } = await actions.saveRatings(ratings);
			update(() => ({ headline }));
		}
		if (isSkipping) return leave(homeHref);
		const found = await loadPeopleInTime(actions.loadPeople);
		setPeople(found);
		goTo(found.length > 0 ? "people" : "reveal");
	}

	async function afterProfile() {
		// Nobody gets in without a confirmed email, "Skip for now" included.
		if (!isVerified) return goTo("verify");
		await saveRatingsAndMoveOn();
	}

	const submitProfile = () =>
		run(async () => {
			if (!draft) return;
			await actions.saveProfile({
				handle: draft.handle,
				displayName: draft.displayName.trim(),
				region: draft.region,
			});
			setSavedHandle(draft.handle);
			if (portrait.pending) {
				await actions.uploadPortrait(portrait.pending);
				portrait.markUploaded();
			}
			await afterProfile();
		}, "Couldn't save your profile. Try again.");

	const skip = () => {
		setIsSkipping(true);
		// An account needs a handle, so that is the one thing left to ask.
		goTo("profile");
	};

	return {
		draft,
		step: draft ? openOnboardingStep(draft.step, { isVerified }) : null,
		deck,
		ratings,
		people,
		portrait,
		savedHandle,
		isVerified,
		isSkipping,
		isBusy,
		importSource,
		update,
		goTo,
		skip,
		submitProfile,
		toggleInterest: (kind: OnboardingKind) =>
			update((current) => ({
				interests: toggleOnboardingInterest(current.interests, kind),
			})),
		startImport: (source: OnboardingImportLiveSource) => {
			setImportSource(source);
			goTo("import");
		},
		finishImport: () => {
			const kind = SOURCE_KIND[importSource];
			update(({ interests }) => ({
				hasImported: true,
				interests: interests.length > 0 ? interests : [kind],
				step: "rate",
			}));
			toast.success("Diary imported. Rate a few more, or continue.");
		},
		confirmEmail: () => setIsVerified(true),
		moveOnAfterVerify: () =>
			run(saveRatingsAndMoveOn, "Couldn't finish setup. Try again."),
		back: () => {
			if (!draft) return;
			setIsSkipping(false);
			const previous = previousOnboardingStep(draft.step, {
				hasInterests: draft.interests.length > 0,
			});
			if (previous) goTo(previous);
		},
		open: (href: string) =>
			run(() => leave(href), "Couldn't finish setup. Try again."),
	};
}
