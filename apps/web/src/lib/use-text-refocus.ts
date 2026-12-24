"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import "@/lib/generated-text.css";

import { detectSoftwareGpuRendering } from "@/lib/detect-software-gpu-rendering";
import {
	groupRefocusPieces,
	splitRefocusPieces,
} from "@/lib/text-refocus-chunks";

/** Mark each element whose copy changes with this attribute. */
export const TEXT_REFOCUS_ATTRIBUTE = "data-text-refocus";
/** Also set this on copy a model wrote: it arrives in colour, then settles. */
export const GENERATED_ATTRIBUTE = "data-generated";
const TARGET_SELECTOR = `[${TEXT_REFOCUS_ATTRIBUTE}]`;

const EASE_SETTLE = "cubic-bezier(.2,0,0,1)";
const EASE_LEAVE = "cubic-bezier(.4,0,1,1)";
const BLUR = "blur(7px)";
const SHARP = "blur(0px)";
const LEAVE_MS = 240;
const ARRIVE_MS = 440;
/** New words wait this long behind the old ones, so the two never sit sharp together. */
const ARRIVE_LAG_MS = 130;
/** Time for the wave to cross the copy: longer for taller copy, up to a cap. */
const WAVE_MIN_MS = 140;
const WAVE_MAX_MS = 440;
const WAVE_MS_PER_PX = 1.1;
/** Moving pieces per layer; longer reviews move in groups of words. */
const MAX_PIECES = 56;
/** How far down a line's right end counts, so each line reads left to right. */
const LINE_SLANT_PX = 28;

/** Once generated words are all in, their colour drains to the resting wash. */
const SETTLE_MS = 700;

const WAIT_DELAY_MS = 150;
const WAIT_BREATH_MS = 850;
const WAIT_OPACITY = 0.45;

type Piece = {
	el: HTMLElement;
	/** 0 at the top left of the copy, 1 at the bottom right. */
	front: number;
	visible: boolean;
};

type Run = {
	arriving: HTMLElement[];
	pieces: Piece[];
	hidden: HTMLElement[];
	animations: Animation[];
	/** Every word has arrived; only the colour is still settling. */
	settling: boolean;
};

type Capture = { layers: HTMLElement[]; pieces: Piece[]; height: number };

function prefersReducedMotion() {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A still copy of `source`, placed exactly over it. */
function cloneInPlace(source: HTMLElement, origin: DOMRect): HTMLElement {
	const rect = source.getBoundingClientRect();
	const clone = source.cloneNode(true) as HTMLElement;
	clone.removeAttribute("id");
	clone.removeAttribute(TEXT_REFOCUS_ATTRIBUTE);
	for (const child of clone.querySelectorAll("[id]")) {
		child.removeAttribute("id");
	}
	Object.assign(clone.style, {
		position: "absolute",
		margin: "0",
		opacity: "1",
		maxWidth: "none",
		left: `${rect.left - origin.left}px`,
		top: `${rect.top - origin.top}px`,
		width: `${rect.width}px`,
	});
	return clone;
}

/**
 * Paints each word of a generated layer in the hue the resting gradient has at
 * that spot. A gradient clipped to text can't show through words that blur or
 * fade on their own, so the copies carry plain colours instead.
 */
function tintGenerated(
	layers: HTMLElement[],
	origin: DOMRect,
	strength: "fresh" | "rest",
) {
	const words = layers
		.filter((layer) => layer.hasAttribute(GENERATED_ATTRIBUTE))
		.flatMap((layer) => {
			layer.removeAttribute(GENERATED_ATTRIBUTE);
			return Array.from(
				layer.querySelectorAll<HTMLElement>("span:not(:has(*))"),
			);
		})
		// Links keep their own colour, as they do at rest.
		.filter((word) => !word.closest("a"))
		// A moving group can wrap onto the next line, so colour goes word by word.
		.flatMap((group) => {
			const words = splitRefocusPieces(group.textContent ?? "").map((text) => {
				const word = document.createElement("span");
				word.textContent = text;
				return word;
			});
			group.replaceChildren(...words);
			return words;
		})
		.map((word) => ({ word, rect: word.getClientRects()[0] }));
	for (const { word, rect } of words) {
		if (!rect) continue;
		const across = Math.min(
			1,
			Math.max(
				0,
				(rect.left + rect.width / 2 - origin.left) / Math.max(1, origin.width),
			),
		);
		const [from, to] = across < 0.5 ? [1, 2] : [2, 3];
		const share = Math.round((across < 0.5 ? across : across - 0.5) * 200);
		const hue = `color-mix(in oklab, var(--generated-${to}) ${share}%, var(--generated-${from}))`;
		word.style.color = `color-mix(in oklab, ${hue} var(--generated-${strength}), var(--foreground))`;
	}
}

/**
 * Wraps the words in inline spans. Inline (not inline-block) keeps every line
 * break where the real copy has it.
 */
function wrapPieces(layers: HTMLElement[]): HTMLElement[] {
	const texts: { node: Text; pieces: string[] }[] = [];
	for (const layer of layers) {
		const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const node = walker.currentNode as Text;
			texts.push({ node, pieces: splitRefocusPieces(node.data) });
		}
	}
	const total = texts.reduce((sum, text) => sum + text.pieces.length, 0);
	const groupSize = Math.ceil(total / MAX_PIECES);

	const wrapped: HTMLElement[] = [];
	for (const { node, pieces } of texts) {
		const spans = groupRefocusPieces(pieces, groupSize).map((text) => {
			const span = document.createElement("span");
			span.textContent = text;
			return span;
		});
		node.replaceWith(...spans);
		wrapped.push(...spans);
	}
	// Icons inside mention links are not text, so they move as their own piece.
	for (const layer of layers) {
		wrapped.push(
			...(Array.from(
				layer.querySelectorAll("svg"),
			) as unknown[] as HTMLElement[]),
		);
	}
	return wrapped;
}

function measurePieces(
	elements: HTMLElement[],
	origin: DOMRect,
	height: number,
): Piece[] {
	const span = Math.max(1, height + LINE_SLANT_PX);
	return elements.map((el) => {
		const rect = el.getClientRects()[0];
		if (!rect) return { el, front: 0, visible: false };
		const across = (rect.left - origin.left) / Math.max(1, origin.width);
		const down = rect.top - origin.top + across * LINE_SLANT_PX;
		return {
			el,
			front: Math.min(1, Math.max(0, down / span)),
			visible: rect.bottom > 0 && rect.top < window.innerHeight,
		};
	});
}

/**
 * Pulls focus from one version of some copy to another: the old words blur out
 * in a wave from the top while the new ones come sharp behind them.
 *
 * React keeps owning the real copy. The moving words are throwaway copies in
 * `stageRef` (an empty, `aria-hidden` element), so links, selection and screen
 * readers only ever deal with the real text.
 *
 * Call `capture()` just before the state change that swaps the copy, and pass a
 * `version` that changes with it.
 */
export function useTextRefocus({
	version,
	waiting,
}: {
	version: unknown;
	/** The next copy is on its way: the current copy breathes. */
	waiting: boolean;
}) {
	const rootRef = useRef<HTMLDivElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const captureRef = useRef<Capture | null>(null);
	const runRef = useRef<Run | null>(null);
	const breathRef = useRef<Animation[]>([]);

	const stop = useCallback(() => {
		const run = runRef.current;
		runRef.current = null;
		if (!run) return;
		for (const animation of run.animations) animation.cancel();
		for (const el of run.hidden) el.style.removeProperty("opacity");
		stageRef.current?.replaceChildren();
	}, []);

	const capture = useCallback(() => {
		const root = rootRef.current;
		const stage = stageRef.current;
		captureRef.current = null;
		if (!root || !stage || prefersReducedMotion()) return;

		const origin = root.getBoundingClientRect();
		// Words that have all arrived leave like any other resting copy.
		if (runRef.current?.settling) stop();
		const running = runRef.current;
		if (running) {
			// Reversed mid-way: the arriving words leave from wherever they are now.
			const looks = running.pieces.map(({ el }) => {
				const style = getComputedStyle(el);
				return { opacity: style.opacity, filter: style.filter };
			});
			const layers = running.arriving;
			stop();
			running.pieces.forEach(({ el }, index) => {
				Object.assign(el.style, looks[index]);
			});
			stage.replaceChildren(...layers);
			captureRef.current = {
				layers,
				// Measured again: the reader may have scrolled since the run began.
				pieces: measurePieces(
					running.pieces.map(({ el }) => el),
					origin,
					origin.height,
				),
				height: origin.height,
			};
			return;
		}

		const targets = Array.from(
			root.querySelectorAll<HTMLElement>(TARGET_SELECTOR),
		);
		const opacity = targets[0] ? getComputedStyle(targets[0]).opacity : "1";
		const layers = targets.map((target) => cloneInPlace(target, origin));
		const wrapped = wrapPieces(layers);
		stage.replaceChildren(...layers);
		tintGenerated(layers, origin, "rest");
		const pieces = measurePieces(wrapped, origin, origin.height);
		// Leave from the brightness the waiting copy had reached.
		for (const { el } of pieces) el.style.opacity = opacity;
		captureRef.current = { layers, pieces, height: origin.height };
	}, [stop]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `version` is the trigger — the copy it stands for is read from the DOM.
	useLayoutEffect(() => {
		const before = captureRef.current;
		captureRef.current = null;
		const root = rootRef.current;
		const stage = stageRef.current;
		if (!before || !root || !stage) return;

		for (const animation of breathRef.current) animation.cancel();
		breathRef.current = [];

		const origin = root.getBoundingClientRect();
		const targets = Array.from(
			root.querySelectorAll<HTMLElement>(TARGET_SELECTOR),
		);
		const arriving = targets.map((target) => cloneInPlace(target, origin));
		const wrapped = wrapPieces(arriving);
		stage.append(...arriving);
		const tinted = arriving.filter((layer) =>
			layer.hasAttribute(GENERATED_ATTRIBUTE),
		);
		tintGenerated(arriving, origin, "fresh");
		const pieces = measurePieces(wrapped, origin, origin.height);
		for (const target of targets) target.style.opacity = "0";

		const wave = Math.min(
			WAVE_MAX_MS,
			WAVE_MIN_MS +
				Math.min(origin.height, window.innerHeight) * WAVE_MS_PER_PX,
		);
		const soft = !detectSoftwareGpuRendering();
		const animations: Animation[] = [];

		for (const { el, front, visible } of before.pieces) {
			if (!visible) {
				el.style.opacity = "0";
				continue;
			}
			animations.push(
				el.animate(soft ? { opacity: 0, filter: BLUR } : { opacity: 0 }, {
					duration: LEAVE_MS,
					delay: front * wave,
					easing: EASE_LEAVE,
					fill: "forwards",
				}),
			);
		}
		for (const { el, front, visible } of pieces) {
			if (!visible) continue;
			animations.push(
				el.animate(
					soft
						? { opacity: [0, 1], filter: [BLUR, SHARP] }
						: { opacity: [0, 1] },
					{
						duration: ARRIVE_MS,
						delay: ARRIVE_LAG_MS + front * wave,
						easing: EASE_SETTLE,
						fill: "backwards",
					},
				),
			);
		}

		const grows = origin.height > before.height;
		if (Math.abs(origin.height - before.height) >= 1) {
			animations.push(
				root.animate(
					{ height: [`${before.height}px`, `${origin.height}px`] },
					{
						duration: ARRIVE_MS,
						// Shorter copy waits for the last old lines to clear before closing up.
						delay: grows ? 0 : wave,
						easing: EASE_SETTLE,
						fill: "backwards",
					},
				),
			);
		}

		const run: Run = {
			arriving,
			pieces,
			hidden: targets,
			animations,
			settling: false,
		};
		runRef.current = run;
		// Rejects when a run is cancelled; whoever cancelled it has cleaned up.
		Promise.all(animations.map((animation) => animation.finished)).then(
			() => {
				if (runRef.current !== run) return;
				if (tinted.length === 0) {
					stop();
					return;
				}
				// The real copy is already underneath, so fading the coloured words
				// drains the colour without the text ever dimming.
				run.settling = true;
				for (const el of run.hidden) el.style.removeProperty("opacity");
				run.animations = tinted.map((layer) =>
					layer.animate(
						{ opacity: [1, 0] },
						{ duration: SETTLE_MS, easing: "ease-in-out", fill: "forwards" },
					),
				);
				Promise.all(run.animations.map((fade) => fade.finished)).then(
					() => {
						if (runRef.current === run) stop();
					},
					() => {},
				);
			},
			() => {},
		);
	}, [version, stop]);

	useEffect(() => {
		const root = rootRef.current;
		if (!waiting || !root || prefersReducedMotion()) return;
		breathRef.current = Array.from(
			root.querySelectorAll<HTMLElement>(TARGET_SELECTOR),
		).map((target) =>
			target.animate(
				{ opacity: [1, WAIT_OPACITY] },
				{
					duration: WAIT_BREATH_MS,
					delay: WAIT_DELAY_MS,
					easing: "ease-in-out",
					direction: "alternate",
					iterations: Number.POSITIVE_INFINITY,
				},
			),
		);
		return () => {
			// Still here means no new copy came (it failed): ease back to full.
			for (const animation of breathRef.current) {
				const target = (animation.effect as KeyframeEffect | null)?.target;
				const opacity = target ? getComputedStyle(target).opacity : "1";
				animation.cancel();
				target?.animate(
					{ opacity: [Number(opacity), 1] },
					{ duration: 200, easing: "ease-out" },
				);
			}
			breathRef.current = [];
		};
	}, [waiting]);

	useEffect(() => stop, [stop]);

	return { rootRef, stageRef, capture };
}
