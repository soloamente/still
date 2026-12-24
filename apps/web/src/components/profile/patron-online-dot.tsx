"use client";

import type { PresenceDotState } from "@still/realtime";
import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

export type PatronOnlineDotSize = "sm" | "md" | "lg";

export type PatronPresenceDotState = PresenceDotState;

/** Scale the badge to the portrait — podium tiles use `lg`, feed rows `sm`. */
export function resolvePatronOnlineDotSize(width: number): PatronOnlineDotSize {
	if (width >= 56) return "lg";
	if (width >= 40) return "md";
	return "sm";
}

export const DOT_SIZE_CLASS: Record<PatronOnlineDotSize, string> = {
	sm: "size-2.5",
	md: "size-3",
	lg: "size-3.5",
};

/** Sit on the rim of the circle — geometric center reads too high/inward. */
export const DOT_POSITION_CLASS: Record<PatronOnlineDotSize, string> = {
	sm: "right-0 bottom-0 translate-x-[18%] translate-y-[18%]",
	md: "right-0 bottom-0 translate-x-[14%] translate-y-[14%]",
	lg: "right-0.5 bottom-0.5 translate-x-[8%] translate-y-[8%]",
};

const DOT_SCRIM_SHADOW =
	"shadow-[0_0_0_2px_var(--background),0_1px_4px_color-mix(in_oklab,black_32%,transparent)] dark:shadow-[0_0_0_2px_var(--background),0_1px_5px_color-mix(in_oklab,black_55%,transparent)]";

/** Fixed colors: theme accents change with the page and could turn Away green. */
const DOT_COLOR_CLASS: Record<PatronPresenceDotState, string> = {
	active: "bg-emerald-400",
	away: "bg-orange-400",
	dnd: "bg-red-500",
	offline: "bg-muted-foreground",
};

/**
 * The pieces cut out of the disc, so each status has its own shape as well as its
 * own color: solid, crescent, bar and ring. Every piece keeps its size and only
 * scales in or out, so changing shape never causes layout.
 */
const DOT_CUTOUTS = [
	{
		state: "away",
		className: "-top-[18%] right-[38%] bottom-[38%] -left-[18%]",
	},
	{ state: "dnd", className: "inset-x-[20%] inset-y-[39%]" },
	{ state: "offline", className: "inset-[28%]" },
] as const;

/** Background color for each presence badge. */
export function presenceDotSurfaceClass(state: PatronPresenceDotState): string {
	return cn("rounded-full", DOT_SCRIM_SHADOW, DOT_COLOR_CLASS[state]);
}

export function PresenceDotCutout({
	state,
	morphs = false,
}: {
	state: PatronPresenceDotState;
	/** Keep every piece mounted so the shape can grow into the next one. */
	morphs?: boolean;
}) {
	const cutouts = morphs
		? DOT_CUTOUTS
		: DOT_CUTOUTS.filter((cutout) => cutout.state === state);
	if (cutouts.length === 0) return null;

	return (
		<span aria-hidden className="absolute inset-0 overflow-hidden rounded-full">
			{cutouts.map((cutout) => (
				<span
					key={cutout.state}
					className={cn(
						"absolute rounded-full bg-(--dot-cutout,var(--background))",
						cutout.className,
						morphs &&
							"transition-[scale] duration-200 ease-out motion-reduce:transition-none",
						cutout.state !== state && "scale-0",
					)}
				/>
			))}
		</span>
	);
}

const DOT_POP_KEYFRAMES = [{ scale: 1 }, { scale: 1.12 }, { scale: 1 }];
const DOT_POP_MS = 180;

/**
 * Inline pulsing emerald “online / live” cue for settings copy and legends —
 * same green as active `PatronOnlineDot`, with a soft ping (respects reduced motion).
 */
export function PatronPresencePulseDot({
	className,
	label = "Online status indicator",
}: {
	className?: string;
	/** Accessible name when the cue is meaningful on its own. */
	label?: string;
}) {
	return (
		<span
			role="img"
			aria-label={label}
			className={cn("relative inline-flex size-2.5 shrink-0", className)}
		>
			<span
				aria-hidden
				className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/45 motion-reduce:animate-none"
			/>
			<span
				aria-hidden
				className="relative inline-flex size-2.5 rounded-full bg-emerald-400"
			/>
		</span>
	);
}

/**
 * Presence badge for patron portraits: a color and a shape per state, with a pop when
 * it arrives and when the state changes. Pages can hold dozens, so it runs on CSS and
 * the browser's own animations only. Display only; the picker on your own dot is
 * `PresenceStatusPicker`.
 */
export function PatronOnlineDot({
	presenceState,
	label,
	size = "md",
	className,
}: {
	presenceState: PatronPresenceDotState | null;
	label: string;
	size?: PatronOnlineDotSize;
	className?: string;
}) {
	const reducedMotion = usePrefersReducedMotion();
	const dotRef = useRef<HTMLSpanElement>(null);
	const prevStateRef = useRef<PatronPresenceDotState | null>(null);
	/** A dot that is there on first paint just shows; one that arrives later pops in. */
	const [arrivesLater] = useState(presenceState === null);
	/** Kept after the person leaves, so the dot can fade out in its last color. */
	const [lastState, setLastState] = useState(presenceState);
	if (presenceState && presenceState !== lastState) setLastState(presenceState);

	useEffect(() => {
		const prev = prevStateRef.current;
		prevStateRef.current = presenceState;
		if (!prev || !presenceState || prev === presenceState || reducedMotion) {
			return;
		}
		dotRef.current?.animate(DOT_POP_KEYFRAMES, {
			duration: DOT_POP_MS,
			easing: "ease-out",
		});
	}, [presenceState, reducedMotion]);

	const shownState = presenceState ?? lastState;
	if (!shownState) return null;

	return (
		<span
			ref={dotRef}
			role="img"
			aria-label={label}
			aria-hidden={presenceState ? undefined : true}
			className={cn(
				"pointer-events-none absolute z-30 transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
				presenceDotSurfaceClass(shownState),
				DOT_SIZE_CLASS[size],
				DOT_POSITION_CLASS[size],
				arrivesLater && "starting:scale-25 starting:opacity-0",
				!presenceState && "scale-25 opacity-0",
				className,
			)}
		>
			<PresenceDotCutout state={shownState} />
		</span>
	);
}
