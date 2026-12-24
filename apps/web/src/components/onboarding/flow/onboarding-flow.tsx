"use client";

import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ComponentType } from "react";

import { BrandMark } from "@/components/brand-mark";
import {
	ImportStep,
	LiveImportPanel,
	type OnboardingImportPanelProps,
} from "@/components/onboarding/flow/import-step";
import { InterestsStep } from "@/components/onboarding/flow/interests-step";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { OnboardingToneProvider } from "@/components/onboarding/flow/onboarding-tone";
import { PeopleStep } from "@/components/onboarding/flow/people-step";
import { ProfileStep } from "@/components/onboarding/flow/profile-step";
import { RateStep } from "@/components/onboarding/flow/rate-step";
import { RATING_DECK_SIZE_CLASS } from "@/components/onboarding/flow/rating-deck";
import { RevealStep } from "@/components/onboarding/flow/reveal-step";
import {
	type OnboardingAccount,
	useOnboardingFlow,
} from "@/components/onboarding/flow/use-onboarding-flow";
import { VerifyPanel } from "@/components/onboarding/flow/verify-panel";
import { OnboardingPrimaryButton } from "@/components/onboarding/onboarding-form-controls";
import {
	liveOnboardingActions,
	type OnboardingActions,
} from "@/lib/onboarding-actions";
import { topOnboardingRatings } from "@/lib/onboarding-deck-order";
import {
	ONBOARDING_BEATS,
	onboardingBeatIndex,
	previousOnboardingStep,
} from "@/lib/onboarding-flow-steps";
import type { OnboardingStep } from "@/lib/onboarding-title";

const PROFILE_COVERS = 4;
const REVEAL_COVERS = 5;
/** Steps where "Skip for now" would still save something. */
const SKIPPABLE: readonly OnboardingStep[] = ["interests", "import", "rate"];

type Flow = ReturnType<typeof useOnboardingFlow>;

export type OnboardingFlowProps = {
	account: OnboardingAccount;
	actions?: OnboardingActions;
	ImportPanel?: ComponentType<OnboardingImportPanelProps>;
	homeHref?: string;
};

export function OnboardingFlow({
	account,
	actions = liveOnboardingActions,
	ImportPanel = LiveImportPanel,
	homeHref = "/home",
}: OnboardingFlowProps) {
	const flow = useOnboardingFlow({ account, actions, homeHref });
	const reduceMotion = useReducedMotion();
	const { draft, step } = flow;
	if (!draft || !step) return <div className="min-h-svh bg-background" />;

	return (
		<main className="relative flex min-h-svh flex-col bg-background">
			<OnboardingToneProvider>
				<OnboardingHeader flow={flow} step={step} />
				<AnimatePresence initial={false} mode="wait">
					<motion.div
						animate={{ opacity: 1, y: 0 }}
						className="relative flex w-full flex-1 flex-col px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6"
						exit={{ opacity: 0, transition: { duration: 0.12 } }}
						initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
						key={step}
						transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
					>
						<CurrentStep
							account={account}
							actions={actions}
							flow={flow}
							homeHref={homeHref}
							ImportPanel={ImportPanel}
						/>
					</motion.div>
				</AnimatePresence>
			</OnboardingToneProvider>
		</main>
	);
}

function OnboardingHeader({
	flow,
	step,
}: {
	flow: Flow;
	step: OnboardingStep;
}) {
	const beat = onboardingBeatIndex(step);
	const canGoBack =
		previousOnboardingStep(step, { hasInterests: true }) != null;
	return (
		<header className="relative z-10 grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-[env(safe-area-inset-top)] sm:px-6">
			<div className="flex items-center gap-3">
				{canGoBack ? (
					<button
						aria-label="Back"
						className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-card text-foreground transition-transform duration-200 active:scale-95"
						disabled={flow.isBusy}
						onClick={flow.back}
						type="button"
					>
						<ChevronLeftGlyph18 aria-hidden className="size-4.5" />
					</button>
				) : (
					<BrandMark size="sm" wordmarkFont="sans" />
				)}
			</div>
			<ol
				aria-label={`Step ${beat + 1} of ${ONBOARDING_BEATS.length}: ${ONBOARDING_BEATS[beat]?.label}`}
				className="flex gap-1.5"
			>
				{ONBOARDING_BEATS.map((entry, index) => (
					<li
						aria-current={index === beat ? "step" : undefined}
						className={cn(
							"h-1.5 w-6 rounded-full transition-colors duration-300 sm:w-9",
							index <= beat ? "bg-foreground" : "bg-foreground/16",
						)}
						key={entry.step}
					/>
				))}
			</ol>
			<div className="flex justify-end">
				{SKIPPABLE.includes(step) ? (
					<button
						className="h-10 cursor-pointer whitespace-nowrap rounded-full px-3 font-medium text-foreground/70 text-sm transition-colors duration-200 [@media(hover:hover)]:hover:text-foreground"
						onClick={flow.skip}
						type="button"
					>
						Skip<span className="max-sm:sr-only"> for now</span>
					</button>
				) : null}
			</div>
		</header>
	);
}

function CurrentStep({
	flow,
	account,
	actions,
	ImportPanel,
	homeHref,
}: {
	flow: Flow;
	account: OnboardingAccount;
	actions: OnboardingActions;
	ImportPanel: ComponentType<OnboardingImportPanelProps>;
	homeHref: string;
}) {
	const { draft, step } = flow;
	if (!draft || !step) return null;
	switch (step) {
		case "interests":
			return (
				<InterestsStep
					deck={flow.deck.deck}
					interests={draft.interests}
					onContinue={() => flow.goTo("rate")}
					onImport={flow.startImport}
					onToggle={flow.toggleInterest}
				/>
			);
		case "import":
			return flow.isVerified ? (
				<ImportStep
					ImportPanel={ImportPanel}
					onCancel={() => flow.goTo("interests")}
					onImported={flow.finishImport}
					source={flow.importSource}
				/>
			) : (
				<VerifyPanel
					accountEmail={account.email}
					actions={actions}
					alternative={{
						label: "Rate by hand instead",
						onChoose: () => flow.goTo("interests"),
					}}
					onConfirmed={flow.confirmEmail}
					reason="import your diary"
				/>
			);
		case "rate":
			return <RateStepLoader flow={flow} />;
		case "profile":
			return (
				<ProfileStep
					covers={topOnboardingRatings(draft.decisions, PROFILE_COVERS)}
					displayName={draft.displayName}
					handle={draft.handle}
					imageUrl={flow.portrait.url}
					isLast={flow.isSkipping}
					isPro={account.isPro}
					isSaving={flow.isBusy}
					onChange={(change) => flow.update(() => change)}
					onPortrait={flow.portrait.pick}
					onSubmit={() => void flow.submitProfile()}
					region={draft.region}
					savedHandle={flow.savedHandle}
				/>
			);
		case "verify":
			return flow.isVerified ? (
				<EmailConfirmed
					isBusy={flow.isBusy}
					onContinue={() => void flow.moveOnAfterVerify()}
				/>
			) : (
				<VerifyPanel
					accountEmail={account.email}
					actions={actions}
					onConfirmed={() => {
						flow.confirmEmail();
						void flow.moveOnAfterVerify();
					}}
					reason="finish setting up"
				/>
			);
		case "people":
			return (
				<PeopleStep
					onContinue={() => flow.goTo("reveal")}
					people={flow.people}
					setFollowing={actions.setFollowing}
				/>
			);
		case "reveal":
			return (
				<RevealStep
					covers={topOnboardingRatings(draft.decisions, REVEAL_COVERS)}
					displayName={draft.displayName}
					handle={draft.handle}
					headline={draft.headline}
					imageUrl={flow.portrait.url}
					isLeaving={flow.isBusy}
					onOpenProfile={() => void flow.open(`/profile/${draft.handle}`)}
					onOpenSense={() => void flow.open(homeHref)}
				/>
			);
	}
}

/** Shown while the ratings save, and to try again when that fails. */
function EmailConfirmed({
	isBusy,
	onContinue,
}: {
	isBusy: boolean;
	onContinue: () => void;
}) {
	return (
		<div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6">
			<OnboardingStepHeading title="Email confirmed" />
			<OnboardingPrimaryButton
				className="w-full"
				disabled={isBusy}
				onClick={onContinue}
			>
				{isBusy ? "Saving…" : "Continue"}
			</OnboardingPrimaryButton>
		</div>
	);
}

function RateStepLoader({ flow }: { flow: Flow }) {
	const { deck, hasFailed, retry } = flow.deck;
	const { draft } = flow;
	if (deck && draft) {
		return (
			<RateStep
				decisions={draft.decisions}
				deck={deck}
				hasImported={draft.hasImported}
				kinds={draft.interests}
				onContinue={() => flow.goTo("profile")}
				onDecisions={(decisions) => flow.update(() => ({ decisions }))}
			/>
		);
	}
	if (hasFailed) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
				<p className="font-semibold text-foreground text-xl">
					Couldn't load titles
				</p>
				<OnboardingPrimaryButton className="min-w-40" onClick={retry}>
					Try again
				</OnboardingPrimaryButton>
			</div>
		);
	}
	return (
		<div
			className="flex flex-1 flex-col items-center gap-5 pt-16"
			role="status"
		>
			<span className="sr-only">Loading titles</span>
			<div
				className={cn(
					"animate-pulse rounded-[1.75rem] bg-card motion-reduce:animate-none",
					RATING_DECK_SIZE_CLASS,
				)}
			/>
			<div className="h-6 w-40 animate-pulse rounded-full bg-card motion-reduce:animate-none" />
		</div>
	);
}
