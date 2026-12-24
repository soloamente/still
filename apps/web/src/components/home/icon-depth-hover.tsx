"use client";

// 2.5D hover motion for flat header icons. The icon is stacked over a few
// darker copies pushed back in z, inside a perspective box, so when it turns it
// shows a thickness edge like an extruded badge. The copies are hidden at rest
// and only appear while the icon moves. Motion is the Web Animations API on
// transforms only (compositor-friendly), starts when the pointer enters the
// icon's button or link, and is skipped under prefers-reduced-motion.

import { useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";

/** flip: full turn around the vertical axis · tumble: around the horizontal axis · swing: bell swing. */
export type IconDepthMotion = "flip" | "tumble" | "swing";

const DEPTH_LAYERS = 5;
/** px between depth layers; 5 × 0.4 ≈ 2px of thickness on a 20px icon. */
const LAYER_STEP_PX = 0.4;

const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";

const MOTIONS: Record<
	IconDepthMotion,
	{ keyframes: Keyframe[]; options: KeyframeAnimationOptions }
> = {
	flip: {
		keyframes: [
			{ transform: "rotateY(0deg)" },
			{ transform: "rotateY(360deg)" },
		],
		options: { duration: 900, easing: EASE_IN_OUT },
	},
	tumble: {
		keyframes: [
			{ transform: "rotateX(0deg)" },
			{ transform: "rotateX(360deg)" },
		],
		options: { duration: 900, easing: EASE_IN_OUT },
	},
	swing: {
		keyframes: [
			{ transform: "rotateZ(0deg) rotateY(0deg)" },
			{ transform: "rotateZ(16deg) rotateY(-35deg)", offset: 0.2 },
			{ transform: "rotateZ(-12deg) rotateY(28deg)", offset: 0.45 },
			{ transform: "rotateZ(7deg) rotateY(-14deg)", offset: 0.68 },
			{ transform: "rotateZ(-3deg) rotateY(6deg)", offset: 0.85 },
			{ transform: "rotateZ(0deg) rotateY(0deg)" },
		],
		options: { duration: 1000, easing: "ease-out" },
	},
};

const ORIGINS: Record<IconDepthMotion, string> = {
	flip: "50% 50%",
	tumble: "50% 50%",
	swing: "50% 12%",
};

type Props = {
	children: ReactNode;
	motion?: IconDepthMotion;
};

export function IconDepthHover({ children, motion = "flip" }: Props) {
	const turnRef = useRef<HTMLSpanElement>(null);
	const reducedMotion = useReducedMotion() ?? false;

	useEffect(() => {
		const turn = turnRef.current;
		if (!turn || reducedMotion || typeof turn.animate !== "function") return;
		const host = turn.closest("a, button") ?? turn;
		let running: Animation | null = null;
		const onEnter = () => {
			if (running) return;
			const { keyframes, options } = MOTIONS[motion];
			turn.dataset.turning = "true";
			running = turn.animate(keyframes, options);
			running.finished
				.catch(() => undefined)
				.finally(() => {
					running = null;
					delete turn.dataset.turning;
				});
		};
		host.addEventListener("pointerenter", onEnter);
		return () => {
			host.removeEventListener("pointerenter", onEnter);
			running?.cancel();
		};
	}, [motion, reducedMotion]);

	return (
		<span className="inline-flex [perspective:64px]">
			<span
				ref={turnRef}
				className="group/depth relative inline-flex [transform-style:preserve-3d]"
				style={{ transformOrigin: ORIGINS[motion] }}
			>
				{Array.from({ length: DEPTH_LAYERS }, (_, i) => {
					const depth = DEPTH_LAYERS - i;
					return (
						<span
							key={depth}
							aria-hidden
							className="pointer-events-none absolute inset-0 inline-flex opacity-0 group-data-[turning=true]/depth:opacity-100"
							style={{
								transform: `translateZ(${-depth * LAYER_STEP_PX}px)`,
								color: `color-mix(in oklab, currentColor ${70 - depth * 6}%, black)`,
							}}
						>
							{children}
						</span>
					);
				})}
				<span className="relative inline-flex">{children}</span>
			</span>
		</span>
	);
}
