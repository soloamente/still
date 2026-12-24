"use client";

/** Adapted from uibrik's free password field (MIT, `../ui/uibrik-license.txt`). */

import { EyeGlyph18 } from "@still/ui/icons/nucleo-ui/EyeGlyph18";
import { EyeSlashGlyph18 } from "@still/ui/icons/nucleo-ui/EyeSlashGlyph18";
import { motion, useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	type RefObject,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";

import "./password-peek.css";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const CHARACTER_SECONDS = 0.22;
/** The whole sweep takes at most this long, however long the password. */
const SWEEP_SECONDS = 0.35;
const MAX_STEP_SECONDS = 0.03;
const BLINK_MS = 180;

const HIDDEN = { opacity: 0, filter: "blur(3px)" };
const SHOWN = { opacity: 1, y: 0, filter: "blur(0px)" };

type Peek = { characters: string[]; style: CSSProperties; scroll: number };

/**
 * Characters rise into view left to right when a password is shown, and lift
 * away when it is hidden. A copy of the text plays over the input, which stays
 * the real field throughout. Toggling midway turns the same characters around
 * from where they are. Place it beside the input in a `relative` box.
 */
export function PasswordPeek({
	inputRef,
	textScrollRef,
	value,
	visible,
}: {
	inputRef: RefObject<HTMLInputElement | null>;
	/** The input's scroll just before the toggle: dots and text differ in width. */
	textScrollRef: RefObject<number>;
	value: string;
	visible: boolean;
}) {
	const reduceMotion = useReducedMotion();
	const wasVisible = useRef(visible);
	const stopRunning = useRef<(() => void) | null>(null);
	const [peek, setPeek] = useState<Peek | null>(null);

	// Before paint, so the input never flashes its new text or dots first.
	useLayoutEffect(() => {
		if (wasVisible.current === visible) return;
		wasVisible.current = visible;
		const input = inputRef.current;
		if (reduceMotion || !value || !input) return;

		const characters = Array.from(value);
		// Midway, the copy on screen keeps its characters and changes direction.
		setPeek(
			(current) =>
				current ?? {
					characters,
					scroll: visible ? input.scrollLeft : textScrollRef.current,
					style: copiedTextStyle(input),
				},
		);
		stopRunning.current?.();
		const stop = hideInputText(input, visible, characters.length, () => {
			// Drop the copy and give the field its text back in the same frame.
			flushSync(() => setPeek(null));
			stop();
		});
		stopRunning.current = stop;
	}, [visible, reduceMotion, value, inputRef, textScrollRef]);

	// Typing, or leaving the page, ends it and shows the field as it is.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `value` is the trigger
	useLayoutEffect(
		() => () => {
			stopRunning.current?.();
			setPeek(null);
		},
		[value],
	);

	if (!peek) return null;
	const step = stepSeconds(peek.characters.length);

	return (
		<span
			aria-hidden
			className="pointer-events-none absolute inset-0 flex items-center overflow-hidden text-foreground"
			style={peek.style}
		>
			<span className="min-w-0 flex-1 overflow-hidden">
				<span
					className="block whitespace-pre"
					style={{ transform: `translateX(${-peek.scroll}px)` }}
				>
					{peek.characters.map((character, index) => (
						<motion.span
							// biome-ignore lint/suspicious/noArrayIndexKey: characters repeat and never reorder
							key={index}
							className="inline-block"
							initial={visible ? { ...HIDDEN, y: 7 } : SHOWN}
							animate={visible ? SHOWN : { ...HIDDEN, y: -7 }}
							transition={{
								duration: CHARACTER_SECONDS,
								ease: EASE_OUT,
								delay: index * step,
							}}
						>
							{character}
						</motion.span>
					))}
				</span>
			</span>
		</span>
	);
}

/** Clears the field's text while the copy plays. Returns a way to stop early. */
function hideInputText(
	input: HTMLInputElement,
	visible: boolean,
	count: number,
	onDone: () => void,
): () => void {
	const name = visible ? "password-text-hold" : "password-text-return";
	input.style.animation = `${name} ${totalSeconds(count)}s ease-in both`;
	const animation = input
		.getAnimations()
		.find((entry) => (entry as CSSAnimation).animationName === name);
	if (animation) animation.onfinish = onDone;
	return () => {
		// First, so a stopped run can't end the one after it.
		if (animation) animation.onfinish = null;
		input.style.animation = "";
	};
}

function copiedTextStyle(input: HTMLInputElement): CSSProperties {
	const css = getComputedStyle(input);
	return {
		font: css.font,
		fontKerning: "none",
		letterSpacing: css.letterSpacing,
		paddingTop: css.paddingTop,
		paddingRight: css.paddingRight,
		paddingBottom: css.paddingBottom,
		paddingLeft: css.paddingLeft,
		// The focused field is scaled up slightly.
		transform: css.transform,
	};
}

function stepSeconds(count: number): number {
	return count > 1 ? Math.min(MAX_STEP_SECONDS, SWEEP_SECONDS / count) : 0;
}

function totalSeconds(count: number): number {
	return stepSeconds(count) * count + CHARACTER_SECONDS;
}

/** Eye that blinks as it changes between open and crossed out. */
export function PeekEye({ visible }: { visible: boolean }) {
	const reduceMotion = useReducedMotion();
	const eyeRef = useRef<HTMLSpanElement>(null);
	const wasVisible = useRef(visible);

	useLayoutEffect(() => {
		if (wasVisible.current === visible) return;
		wasVisible.current = visible;
		if (reduceMotion) return;
		const blink = eyeRef.current?.animate(
			[{ transform: "scaleY(0.08)" }, { transform: "scaleY(1)" }],
			{ duration: BLINK_MS, easing: "ease-out" },
		);
		return () => blink?.cancel();
	}, [visible, reduceMotion]);

	const Icon = visible ? EyeSlashGlyph18 : EyeGlyph18;
	return (
		<span className="flex" ref={eyeRef}>
			<Icon aria-hidden className="size-4.5" />
		</span>
	);
}
