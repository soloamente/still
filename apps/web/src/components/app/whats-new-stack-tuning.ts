import type { Transition } from "motion/react";

/** Spring or easing curve for the stack's moves. */
type StackMotionConfig =
	| { type: "spring"; visualDuration: number; bounce: number }
	| {
			type: "easing";
			duration: number;
			ease: [number, number, number, number];
	  };

/** Every value that shapes the What's New (and month recap) card stack. */
export const WHATS_NEW_STACK_TUNING = {
	stack: {
		/** CSS perspective on the stack — lower = stronger 3D. */
		perspective: 1250,
		/** How far back (translateZ) each card sits behind the one in front. */
		depthPerCard: 120,
		/** Vanishing point height above the front card — taller = bigger peeks. */
		vanishAbove: 234,
		/** Lighter tint on every back card. */
		backTint: 0.12,
		/** Black fade on the first card behind the front one. */
		fadeFirst: 0.08,
		/** Extra black fade per card further back. */
		fadePerCard: 0.16,
		fadeMax: 0.6,
		/** Black backdrop strength. */
		overlayOpacity: 0.85,
	},
	intro: {
		/** Wait for the overlay before the front card lands. */
		delay: 0.5,
		/** Gap between cards as the deck is dealt, front card first. */
		stagger: 0.14,
		/** How far below its slot each card starts. */
		rise: 72,
		overlayFade: 0.28,
	},
	step: {
		/** Cascade between cards when the stack shifts a level. */
		stagger: 0.05,
		/** Where a passed card flies — toward the camera. */
		passZ: 160,
		passY: 24,
		/** How long a passed card takes to fade as it flies toward the camera. */
		leaveFade: 0.32,
		/** Blur on a passed card as it flies past — softens the hand-off. */
		leaveBlur: 4,
		/** New front card's content fades in as it arrives. */
		contentFade: 0.28,
		contentDelay: 0.1,
	},
	close: {
		/** Front card leaves first, then each one behind it. */
		stagger: 0.06,
		drop: 32,
		duration: 0.24,
	},
	motion: {
		type: "spring",
		visualDuration: 0.55,
		bounce: 0.15,
	} as StackMotionConfig,
} as const;

export type WhatsNewStackTuning = typeof WHATS_NEW_STACK_TUNING;

/** Stack motion config → a motion `Transition`. */
export function stackMotionTransition(config: StackMotionConfig): Transition {
	if (config.type === "easing") {
		return { duration: config.duration, ease: config.ease };
	}
	return {
		type: "spring",
		visualDuration: config.visualDuration,
		bounce: config.bounce,
	};
}

/** Seconds the stack motion takes to settle — spring visual duration or easing duration. */
export function stackMotionSeconds(config: StackMotionConfig): number {
	return config.type === "easing" ? config.duration : config.visualDuration;
}
