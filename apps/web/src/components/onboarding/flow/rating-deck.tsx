"use client";

import {
	AnimatePresence,
	motion,
	type PanInfo,
	type Transition,
	useMotionValue,
	useReducedMotion,
	useTransform,
	type Variants,
} from "motion/react";
import type { RefObject } from "react";

import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import {
	type OnboardingTitle,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

/** As tall as the screen allows with the score, shelf and Continue in view. */
export const RATING_DECK_SIZE_CLASS =
	"aspect-2/3 h-[clamp(11rem,calc(100svh-27.25rem),27rem)] sm:h-[clamp(11rem,calc(100svh-29.5rem),27rem)]";

/** How the front card leaves. `flight` is measured from the card to the shelf. */
export type DeckExit =
	| { kind: "unseen" }
	| { kind: "back" }
	| { kind: "scored"; flight: { x: number; y: number; scale: number } | null };

/** Where each card in the stack rests, front first. */
const SLOTS = [
	{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 },
	{ x: 46, y: 6, rotate: 6, scale: 0.9, opacity: 1 },
	{ x: -46, y: 6, rotate: -6, scale: 0.9, opacity: 1 },
] as const;
const INCOMING = { x: 0, y: 10, rotate: 0, scale: 0.8, opacity: 0 };

const SWIPE_DISTANCE = 96;
const SWIPE_VELOCITY = 520;
const SETTLE: Transition = {
	type: "spring",
	stiffness: 380,
	damping: 34,
	zIndex: { duration: 0 },
};
/** A card on its way out passes over the one that takes its place. */
const LEAVING_Z = 20;
const FLIGHT: Transition = {
	duration: 0.42,
	ease: [0.5, 0, 0.2, 1],
	zIndex: { duration: 0 },
};

const cardVariants: Variants = {
	incoming: INCOMING,
	rest: (slot: number) => ({
		...(SLOTS[slot] ?? SLOTS[0]),
		zIndex: 10 - slot,
		transition: SETTLE,
	}),
	leave: (exit: DeckExit) => {
		if (exit.kind === "scored" && exit.flight) {
			return {
				...exit.flight,
				rotate: 0,
				opacity: 1,
				zIndex: LEAVING_Z,
				transition: FLIGHT,
			};
		}
		if (exit.kind === "back") {
			return { ...INCOMING, transition: { duration: 0.16 } };
		}
		const side = exit.kind === "scored" ? 1 : -1;
		return {
			x: side * 340,
			rotate: side * 14,
			opacity: 0,
			zIndex: LEAVING_Z,
			transition: {
				duration: 0.28,
				ease: [0.4, 0, 0.9, 0.6],
				zIndex: { duration: 0 },
			},
		};
	},
};

const reducedVariants: Variants = {
	incoming: { opacity: 0 },
	rest: (slot: number) => ({
		...(SLOTS[slot] ?? SLOTS[0]),
		zIndex: 10 - slot,
		transition: { duration: 0 },
	}),
	leave: { opacity: 0, transition: { duration: 0.12 } },
};

type RatingDeckProps = {
	/** The front card and the two behind it. */
	titles: readonly OnboardingTitle[];
	exit: DeckExit;
	frontRef: RefObject<HTMLDivElement | null>;
	onSwipeLeft: () => void;
	/** Without a score yet, nothing happens and the card comes back. */
	onSwipeRight: () => void;
};

/** The stack of covers. Only transforms and opacity move, so it stays smooth. */
export function RatingDeck({
	titles,
	exit,
	frontRef,
	onSwipeLeft,
	onSwipeRight,
}: RatingDeckProps) {
	return (
		<div className={`relative mx-auto ${RATING_DECK_SIZE_CLASS}`}>
			<AnimatePresence custom={exit} initial={false}>
				{titles.map((title, slot) => (
					<DeckCard
						frontRef={slot === 0 ? frontRef : undefined}
						key={onboardingTitleKey(title)}
						onSwipeLeft={onSwipeLeft}
						onSwipeRight={onSwipeRight}
						slot={slot}
						title={title}
					/>
				))}
			</AnimatePresence>
		</div>
	);
}

function DeckCard({
	title,
	slot,
	frontRef,
	onSwipeLeft,
	onSwipeRight,
}: {
	title: OnboardingTitle;
	slot: number;
	frontRef?: RefObject<HTMLDivElement | null>;
	onSwipeLeft: () => void;
	onSwipeRight: () => void;
}) {
	const reduceMotion = useReducedMotion();
	const isFront = slot === 0;
	const x = useMotionValue(0);
	const unseenOpacity = useTransform(x, [-SWIPE_DISTANCE, -24], [1, 0]);

	function finishSwipe(_: unknown, { offset, velocity }: PanInfo) {
		if (offset.x < -SWIPE_DISTANCE || velocity.x < -SWIPE_VELOCITY) {
			onSwipeLeft();
		} else if (offset.x > SWIPE_DISTANCE || velocity.x > SWIPE_VELOCITY) {
			onSwipeRight();
		}
	}

	return (
		<motion.div
			animate="rest"
			className="absolute inset-0 touch-pan-y will-change-transform data-[front]:cursor-grab data-[front]:active:cursor-grabbing"
			custom={slot}
			data-front={isFront ? "" : undefined}
			drag={isFront ? "x" : false}
			dragElastic={0.7}
			dragMomentum={false}
			dragSnapToOrigin
			exit="leave"
			initial="incoming"
			onDragEnd={finishSwipe}
			ref={frontRef}
			style={{ x }}
			variants={reduceMotion ? reducedVariants : cardVariants}
		>
			<OnboardingCover
				className="size-full rounded-[1.75rem]"
				isEager
				title={title}
			/>
			{/* The two behind sit back in shade instead of behind a shadow. */}
			<span
				aria-hidden
				className="pointer-events-none absolute inset-0 rounded-[1.75rem] bg-background transition-opacity duration-300"
				style={{ opacity: isFront ? 0 : 0.5 }}
			/>
			{isFront ? (
				<motion.span
					aria-hidden
					className="pointer-events-none absolute inset-x-0 top-5 mx-auto w-fit rounded-full bg-background px-4 py-2 font-medium text-foreground text-sm"
					style={{ opacity: unseenOpacity }}
				>
					Haven't seen it
				</motion.span>
			) : null}
		</motion.div>
	);
}
