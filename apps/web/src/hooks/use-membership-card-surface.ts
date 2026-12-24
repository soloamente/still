"use client";

import { type RefObject, useEffect, useRef } from "react";

import type { MembershipStock } from "@/lib/membership-card/stock";
import {
	createSurfaceRenderer,
	RESTING_LIGHT,
	type SurfaceRenderer,
} from "@/lib/membership-card/surface-renderer";
import { readSurfaceType } from "@/lib/membership-card/surface-type";

const MAX_TILT_DEG = 8;
/** How much further a press tips the card toward the finger, and how far it sinks. */
const PRESS_TILT_DEG = 3;
const PRESS_SINK_PX = 12;
const PRESS_SECONDS = 1.3;
/** Seconds for each value to cover about two thirds of what is left. */
const FOLLOW_TILT = 0.11;
const FOLLOW_LIGHT = 0.08;
const FOLLOW_PRESS = 0.07;
const SETTLED = 0.002;
/** A frame after a hidden tab or a long task must not jump. */
const MAX_FRAME_SECONDS = 0.05;

interface CardMotion {
	x: number;
	y: number;
	lightX: number;
	lightY: number;
	lit: number;
	sink: number;
}

const STILL: CardMotion = {
	x: 0,
	y: 0,
	lightX: 0,
	lightY: 0,
	lit: 0,
	sink: 0,
};

function ease(value: number, target: number, seconds: number, follow: number) {
	const next = value + (target - value) * (1 - Math.exp(-seconds / follow));
	return Math.abs(target - next) < SETTLED ? target : next;
}

export interface MembershipCardSurfaceArgs {
	/** Still while the card turns under it, so the tilt never chases itself. */
	hostRef: RefObject<HTMLElement | null>;
	/** The card body: takes the tilt. */
	bodyRef: RefObject<HTMLElement | null>;
	/** Holds the drawn surface, behind the type. */
	surfaceRef: RefObject<HTMLElement | null>;
	/** The Sense mark: the foil copy is drawn exactly over it. */
	markRef: RefObject<HTMLElement | null>;
	/** Holds the type: the foil copy is drawn exactly over that too. */
	faceRef: RefObject<HTMLElement | null>;
	/** Everything printed on the face. A change prints it again. */
	printed: string;
	stock: MembershipStock;
	seed: [number, number];
	/** Off for reduced motion and software GPUs: one frame, then nothing moves. */
	moves: boolean;
}

/**
 * Draws the card's printed face and tilts the card to the pointer.
 * The loop runs only while something is still moving.
 */
export function useMembershipCardSurface({
	hostRef,
	bodyRef,
	surfaceRef,
	markRef,
	faceRef,
	printed,
	stock,
	seed,
	moves,
}: MembershipCardSurfaceArgs): void {
	const rendererRef = useRef<SurfaceRenderer | null>(null);
	const redrawRef = useRef<() => void>(() => {});
	const fitRef = useRef<() => void>(() => {});
	const printRef = useRef({ stock, seed });
	printRef.current = { stock, seed };

	const [seedX, seedY] = seed;
	useEffect(() => {
		rendererRef.current?.setStock(stock, [seedX, seedY]);
		redrawRef.current();
	}, [stock, seedX, seedY]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: new words, new print
	useEffect(() => {
		fitRef.current();
	}, [printed]);

	useEffect(() => {
		const surface = surfaceRef.current;
		const mark = markRef.current;
		const face = faceRef.current;
		if (!surface || !mark || !face) return;

		// The canvas belongs to this effect: a lost context can't be used again.
		const canvas = document.createElement("canvas");
		canvas.className = "absolute inset-0 size-full";
		const renderer = createSurfaceRenderer(canvas);
		if (!renderer) return;

		let gone = false;
		renderer.setStock(printRef.current.stock, printRef.current.seed);
		rendererRef.current = renderer;

		const stampMark = () => {
			renderer.setMark({
				x: mark.offsetLeft,
				y: mark.offsetTop,
				size: mark.offsetWidth,
				letter: mark.textContent?.trim() ?? "",
				fontFamily: getComputedStyle(mark).fontFamily,
			});
		};
		const fit = () => {
			const width = surface.offsetWidth;
			const height = surface.offsetHeight;
			if (width === 0 || height === 0) return;
			const radius = Number.parseFloat(
				getComputedStyle(surface).borderTopLeftRadius,
			);
			renderer.resize({ width, height, radius: radius || 0 });
			stampMark();
			renderer.setType(readSurfaceType(face));
			redrawRef.current();
		};
		const showPlainPrint = () => {
			canvas.remove();
			delete surface.dataset.drawn;
		};

		redrawRef.current = () => renderer.draw(RESTING_LIGHT);
		surface.append(canvas);
		surface.dataset.drawn = "";
		fitRef.current = fit;
		fit();

		const sizeObserver = new ResizeObserver(fit);
		sizeObserver.observe(surface);
		canvas.addEventListener("webglcontextlost", showPlainPrint);
		// The mark is cut from the app typeface, which may still be loading.
		void document.fonts.ready.then(() => {
			if (!gone) fit();
		});

		return () => {
			gone = true;
			sizeObserver.disconnect();
			canvas.removeEventListener("webglcontextlost", showPlainPrint);
			showPlainPrint();
			renderer.destroy();
			rendererRef.current = null;
			redrawRef.current = () => {};
			fitRef.current = () => {};
		};
	}, [surfaceRef, markRef, faceRef]);

	useEffect(() => {
		const host = hostRef.current;
		const body = bodyRef.current;
		if (!host || !body || !moves) return;

		let motion = STILL;
		let target = STILL;
		let press: { x: number; y: number; at: number } | null = null;
		let frame = 0;
		let last = 0;

		const paint = (now: number) => {
			const width = host.offsetWidth;
			const height = host.offsetHeight;
			body.style.transform = `translateZ(${-motion.sink * PRESS_SINK_PX}px) rotateX(${-motion.y * MAX_TILT_DEG}deg) rotateY(${motion.x * MAX_TILT_DEG}deg)`;
			rendererRef.current?.draw({
				x: ((motion.lightX + 1) / 2) * width,
				y: ((motion.lightY + 1) / 2) * height,
				lit: motion.lit,
				tiltX: motion.x,
				tiltY: motion.y,
				press: press
					? { x: press.x, y: press.y, age: (now - press.at) / 1000 }
					: null,
			});
		};

		const step = (now: number) => {
			// The first frame's timestamp can be older than the event that asked for it.
			const seconds = Math.max(
				0,
				Math.min((now - last) / 1000, MAX_FRAME_SECONDS),
			);
			last = now;
			motion = {
				x: ease(motion.x, target.x, seconds, FOLLOW_TILT),
				y: ease(motion.y, target.y, seconds, FOLLOW_TILT),
				lightX: ease(motion.lightX, target.lightX, seconds, FOLLOW_LIGHT),
				lightY: ease(motion.lightY, target.lightY, seconds, FOLLOW_LIGHT),
				lit: ease(motion.lit, target.lit, seconds, FOLLOW_TILT),
				sink: ease(motion.sink, target.sink, seconds, FOLLOW_PRESS),
			};
			if (press && now - press.at > PRESS_SECONDS * 1000) press = null;
			paint(now);

			const settled = (Object.keys(motion) as (keyof CardMotion)[]).every(
				(key) => motion[key] === target[key],
			);
			frame = press || !settled ? requestAnimationFrame(step) : 0;
		};
		const wake = () => {
			if (frame) return;
			last = performance.now();
			frame = requestAnimationFrame(step);
		};
		// A resize or a new plan redraws in place, wherever the card is pointing.
		const restingRedraw = redrawRef.current;
		redrawRef.current = () => paint(performance.now());

		const readPointer = (event: PointerEvent) => {
			const rect = host.getBoundingClientRect();
			const clamp = (value: number) => Math.max(-1, Math.min(1, value));
			return {
				x: clamp(((event.clientX - rect.left) / rect.width) * 2 - 1),
				y: clamp(((event.clientY - rect.top) / rect.height) * 2 - 1),
			};
		};
		const lookAt = ({ x, y }: { x: number; y: number }) => {
			// Coming in fresh, the light starts under the pointer, not across the card.
			if (motion.lit === 0) motion = { ...motion, lightX: x, lightY: y };
			target = { ...target, x, y, lightX: x, lightY: y, lit: 1 };
			wake();
		};
		const onMove = (event: PointerEvent) => {
			if (event.pointerType !== "touch") lookAt(readPointer(event));
		};
		const onDown = (event: PointerEvent) => {
			if (event.button !== 0) return;
			if ((event.target as Element).closest("button, a")) return;
			const point = readPointer(event);
			lookAt(point);
			const lean = 1 + PRESS_TILT_DEG / MAX_TILT_DEG;
			target = { ...target, x: point.x * lean, y: point.y * lean, sink: 1 };
			press = {
				x: ((point.x + 1) / 2) * host.offsetWidth,
				y: ((point.y + 1) / 2) * host.offsetHeight,
				at: performance.now(),
			};
		};
		const rest = () => {
			target = { ...target, x: 0, y: 0, lit: 0, sink: 0 };
			wake();
		};
		const onUp = (event: PointerEvent) => {
			if (event.pointerType === "touch") rest();
			else if (target.sink !== 0) {
				const point = readPointer(event);
				target = { ...target, x: point.x, y: point.y, sink: 0 };
				wake();
			}
		};

		host.addEventListener("pointermove", onMove);
		host.addEventListener("pointerdown", onDown);
		host.addEventListener("pointerup", onUp);
		host.addEventListener("pointercancel", rest);
		host.addEventListener("pointerleave", rest);

		return () => {
			cancelAnimationFrame(frame);
			host.removeEventListener("pointermove", onMove);
			host.removeEventListener("pointerdown", onDown);
			host.removeEventListener("pointerup", onUp);
			host.removeEventListener("pointercancel", rest);
			host.removeEventListener("pointerleave", rest);
			body.style.transform = "";
			redrawRef.current = restingRedraw;
			restingRedraw();
		};
	}, [hostRef, bodyRef, moves]);
}
