"use client";

import { motion, useReducedMotion } from "motion/react";
import type { RefObject } from "react";

import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import { formatLogRatingDisplay } from "@/lib/log-rating";
import {
	type OnboardingRating,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

const SHOWN = 5;
/** A new cover shows once the flying one has landed on it. */
const LANDING_DELAY = 0.36;

type RatingShelfProps = {
	/** Oldest first. The newest sits on the left, where covers land. */
	ratings: readonly OnboardingRating[];
	minimum: number;
	/** The spot a scored cover flies to. */
	landingRef: RefObject<HTMLDivElement | null>;
	onReopen: (rating: OnboardingRating) => void;
};

export function RatingShelf({
	ratings,
	minimum,
	landingRef,
	onReopen,
}: RatingShelfProps) {
	const reduceMotion = useReducedMotion();
	const newest = ratings.toReversed().slice(0, SHOWN);
	const hidden = ratings.length - newest.length;
	const emptySlots = Math.max(0, minimum - newest.length);

	return (
		<div className="flex h-14 shrink-0 items-center gap-1 sm:h-18 sm:gap-1.5">
			<ul
				aria-label="Your ratings"
				className="flex items-center gap-1 sm:gap-1.5"
			>
				{newest.map((rating, index) => (
					<motion.li
						className="relative h-14 w-9 sm:h-18 sm:w-12"
						key={onboardingTitleKey(rating.title)}
						layout={reduceMotion ? false : "position"}
						ref={index === 0 ? (landingRef as RefObject<never>) : undefined}
						transition={{ type: "spring", stiffness: 420, damping: 36 }}
					>
						<motion.button
							animate={{ opacity: 1 }}
							aria-label={`${rating.title.title}, ${formatLogRatingDisplay(rating.rating)}. Change score`}
							className="group block size-full cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-offset-2 sm:rounded-xl"
							initial={{ opacity: 0 }}
							onClick={() => onReopen(rating)}
							transition={{
								duration: 0.08,
								delay: reduceMotion ? 0 : LANDING_DELAY,
							}}
							type="button"
						>
							<OnboardingCover
								className="size-full rounded-lg sm:rounded-xl"
								isEager
								title={rating.title}
							/>
							<span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-linear-to-t from-black/85 to-transparent pt-4 pb-1 text-center font-semibold text-white text-xs tabular-nums sm:rounded-b-xl">
								{formatLogRatingDisplay(rating.rating)}
							</span>
						</motion.button>
					</motion.li>
				))}
			</ul>
			{Array.from({ length: emptySlots }, (_, index) => (
				<div
					aria-hidden
					className="h-14 w-9 rounded-lg bg-foreground/8 sm:h-18 sm:w-12 sm:rounded-xl"
					// biome-ignore lint/suspicious/noArrayIndexKey: identical placeholders.
					key={index}
					ref={newest.length === 0 && index === 0 ? landingRef : undefined}
				/>
			))}
			{hidden > 0 ? (
				<span className="min-w-8 pl-1 font-medium text-muted-foreground text-sm tabular-nums">
					+{hidden}
				</span>
			) : null}
		</div>
	);
}
