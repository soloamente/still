"use client";

import { cn } from "@still/ui/lib/utils";
import { motion, type Transition } from "motion/react";
import type { ReactNode } from "react";

import {
	stackMotionSeconds,
	stackMotionTransition,
	type WhatsNewStackTuning,
} from "./whats-new-stack-tuning";

/**
 * Shared 3D card stack — What's New and the month recap (Community highlights)
 * deal, step and close their cards with the same motion and tuning.
 * Mark the front card's main action with `data-card-stack-primary` so focus follows it.
 */

/** Card fade on the intro — quick, so the rise carries the motion. */
export const INTRO_OPACITY_S = 0.25;
/** Content leaving the front card clears quickly so back cards stay blank. */
export const CONTENT_OUT_S = 0.15;

/** Settle time for the intro: last card's delay plus the stack motion. */
export function introSettleMs(
	cardCount: number,
	tuning: WhatsNewStackTuning,
): number {
	const lastDelay =
		tuning.intro.delay + Math.max(cardCount - 1, 0) * tuning.intro.stagger;
	return Math.round((lastDelay + stackMotionSeconds(tuning.motion)) * 1000);
}

type StackPose = { y: number; z: number; opacity: number; filter: string };

/** Where a card sits for its distance from the front (negative = already passed). */
export function stackPose(
	depth: number,
	tuning: WhatsNewStackTuning,
): StackPose {
	if (depth < 0) {
		return {
			y: tuning.step.passY,
			z: tuning.step.passZ,
			opacity: 0,
			filter: `blur(${tuning.step.leaveBlur}px)`,
		};
	}
	return {
		y: 0,
		z: -depth * tuning.stack.depthPerCard,
		opacity: 1,
		filter: "blur(0px)",
	};
}

/** How far a card `depth` levels back peeks above the front card once projected. */
export function stackPeekPx(
	depth: number,
	tuning: WhatsNewStackTuning,
): number {
	const { perspective, depthPerCard, vanishAbove } = tuning.stack;
	const projectedScale = perspective / (perspective + depth * depthPerCard);
	return vanishAbove * (1 - projectedScale);
}

export function stackTint(depth: number, tuning: WhatsNewStackTuning): number {
	return depth > 0 ? tuning.stack.backTint : 0;
}

/** Further cards are seen less and less — they fade toward the black overlay. */
export function stackFade(depth: number, tuning: WhatsNewStackTuning): number {
	if (depth <= 0) return 0;
	const { fadeFirst, fadePerCard, fadeMax } = tuning.stack;
	return Math.min(fadeFirst + (depth - 1) * fadePerCard, fadeMax);
}

/** Arrow / Escape keys typed into the DialKit panel must not drive the dialog. */
export function isTypingTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	return (
		target.isContentEditable ||
		target.closest("input, textarea, select, [contenteditable]") !== null
	);
}

export function StackCard({
	depth,
	cardCount,
	intro,
	reduceMotion,
	tuning,
	contentClassName = "flex min-h-0 flex-1 flex-col gap-2 md:flex-row",
	children,
}: {
	depth: number;
	cardCount: number;
	intro: boolean;
	reduceMotion: boolean;
	tuning: WhatsNewStackTuning;
	/** Layout of the card body — What's New splits copy/media side by side on md+. */
	contentClassName?: string;
	children: ReactNode;
}) {
	const pose = stackPose(depth, tuning);
	const isFront = depth === 0;
	const level = Math.max(depth, 0);
	// Intro deals the deck one card at a time: front card first, then each one
	// rises after it and pushes back into its slot.
	const introDelay = tuning.intro.delay + level * tuning.intro.stagger;
	// Explore/Back: the cards behind follow the new front card in a cascade.
	const stepDelay = level * tuning.step.stagger;
	// Close: front card leaves first, back-most last.
	const exitDelay = level * tuning.close.stagger;

	const moveDelay = intro ? introDelay : stepDelay;
	// Movement, tint and depth fade all ride the same spring so a step reads as one motion.
	const moveTransition: Transition = reduceMotion
		? { duration: 0 }
		: { ...stackMotionTransition(tuning.motion), delay: moveDelay };
	const fadeDuration = intro ? INTRO_OPACITY_S : tuning.step.leaveFade;
	const transition: Transition = reduceMotion
		? { default: { duration: 0 }, opacity: { duration: 0.18 } }
		: {
				...moveTransition,
				// Opacity and blur use a tween, not the spring, so a passed card
				// clears cleanly while it flies toward the camera.
				opacity: { duration: fadeDuration, ease: "easeOut", delay: moveDelay },
				filter: { duration: fadeDuration, ease: "easeOut", delay: moveDelay },
			};
	const contentTransition: Transition = reduceMotion
		? { duration: 0.12 }
		: isFront
			? {
					duration: tuning.step.contentFade,
					ease: "easeOut",
					delay: intro ? introDelay : tuning.step.contentDelay,
				}
			: { duration: CONTENT_OUT_S, ease: "easeOut" };

	return (
		<motion.div
			// The page's Lenis scroll is paused while the stack is open; let the card scroll.
			data-lenis-prevent
			style={{
				// Passed cards sit above the stack while they leave.
				zIndex: depth < 0 ? cardCount + 1 : cardCount - depth,
			}}
			className={cn(
				"relative flex max-h-[calc(100svh-5rem)] flex-col overflow-y-auto overscroll-contain rounded-[2rem] bg-card p-2 text-foreground [grid-area:1/1] [scrollbar-width:none] md:max-h-none md:overflow-visible [&::-webkit-scrollbar]:hidden",
				!isFront && "pointer-events-none",
			)}
			initial={
				reduceMotion
					? { ...pose, opacity: 0 }
					: { opacity: 0, y: tuning.intro.rise, z: 0, filter: "blur(0px)" }
			}
			animate={{ ...pose, transition }}
			exit={
				reduceMotion
					? { opacity: 0, transition: { duration: 0.18 } }
					: {
							opacity: 0,
							y: tuning.close.drop,
							transition: {
								duration: tuning.close.duration,
								ease: [0.4, 0, 1, 1],
								delay: exitDelay,
							},
						}
			}
			inert={!isFront}
			aria-hidden={!isFront}
			data-card-stack-front={isFront ? "" : undefined}
		>
			<motion.div
				className={contentClassName}
				initial={false}
				animate={{ opacity: isFront ? 1 : 0 }}
				transition={contentTransition}
			>
				{children}
			</motion.div>
			{/* Lighter tint on back cards — reads as a stack without borders or shadows. */}
			<motion.div
				aria-hidden
				className="pointer-events-none absolute inset-0 rounded-[2rem] bg-foreground"
				initial={false}
				animate={{ opacity: stackTint(depth, tuning) }}
				transition={moveTransition}
			/>
			{/* Depth fade — each card further back is seen less. */}
			<motion.div
				aria-hidden
				className="pointer-events-none absolute inset-0 rounded-[2rem] bg-absolute-black"
				initial={false}
				animate={{ opacity: stackFade(depth, tuning) }}
				transition={moveTransition}
			/>
		</motion.div>
	);
}
