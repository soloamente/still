"use client";

import { motion, useReducedMotion } from "motion/react";
import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { useOnboardingTone } from "@/components/onboarding/flow/onboarding-tone";
import { OnboardingPortrait } from "@/components/onboarding/flow/portrait-picker";
import {
	OnboardingPrimaryButton,
	OnboardingSecondaryButton,
} from "@/components/onboarding/onboarding-form-controls";
import {
	type OnboardingTitle,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

const FAN_STEP_X = 58;
const FAN_STEP_ROTATE = 7;
const FAN_STEP_Y = 9;

/** Where a cover rests in the fan: the best title in the middle, on top. */
function fanPlace(index: number) {
	const side = index % 2 === 0 ? 1 : -1;
	const distance = Math.ceil(index / 2) * side;
	return {
		x: `${distance * FAN_STEP_X}%`,
		y: Math.abs(distance) * FAN_STEP_Y,
		rotate: distance * FAN_STEP_ROTATE,
		zIndex: 10 - index,
	};
}

export function RevealStep({
	displayName,
	handle,
	headline,
	imageUrl,
	covers,
	isLeaving,
	onOpenSense,
	onOpenProfile,
}: {
	displayName: string;
	handle: string;
	/** Their taste in words, or null when there isn't enough to say yet. */
	headline: string | null;
	imageUrl: string | null;
	covers: readonly OnboardingTitle[];
	isLeaving: boolean;
	onOpenSense: () => void;
	onOpenProfile: () => void;
}) {
	const reduceMotion = useReducedMotion();
	useOnboardingTone(covers[0]?.posterUrl ?? null);
	const firstName = displayName.trim().split(/\s+/)[0] || handle;

	return (
		<div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-8">
			{covers.length > 0 ? (
				<div aria-hidden className="grid place-items-center pb-4">
					{covers.map((cover, index) => {
						const { zIndex, ...place } = fanPlace(index);
						return (
							<motion.div
								animate={{ ...place, scale: 1, opacity: 1 }}
								className="w-28 will-change-transform [grid-area:1/1] sm:w-40"
								initial={
									reduceMotion
										? false
										: { x: "0%", y: 40, rotate: 0, scale: 0.8, opacity: 0 }
								}
								key={onboardingTitleKey(cover)}
								style={{ zIndex }}
								transition={{
									type: "spring",
									stiffness: 130,
									damping: 18,
									delay: 0.12 + index * 0.05,
								}}
							>
								<OnboardingCover
									className="w-full rounded-[1.25rem] sm:rounded-3xl"
									isEager
									title={cover}
								/>
							</motion.div>
						);
					})}
				</div>
			) : null}
			<OnboardingPortrait
				className={`relative z-20 size-24 ${covers.length > 0 ? "-mt-20" : ""}`}
				imageUrl={imageUrl}
				name={displayName}
			/>
			<OnboardingStepHeading title={`You're in, ${firstName}`}>
				{headline ??
					"Log what you watch and play, and your taste takes shape here."}
			</OnboardingStepHeading>
			<div className="flex w-full max-w-sm flex-col gap-2">
				<OnboardingPrimaryButton
					className="w-full"
					disabled={isLeaving}
					onClick={onOpenSense}
				>
					{isLeaving ? "Opening…" : "Open Sense"}
				</OnboardingPrimaryButton>
				<OnboardingSecondaryButton
					className="w-full"
					disabled={isLeaving}
					nested
					onClick={onOpenProfile}
				>
					See my profile
				</OnboardingSecondaryButton>
			</div>
		</div>
	);
}
