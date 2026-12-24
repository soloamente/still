"use client";

/** Adapted from uibrik's free sync button (MIT, `uibrik-license.txt`). */

import { CircleCheckGlyph18 } from "@still/ui/icons/nucleo-ui/CircleCheckGlyph18";
import { RefreshClockwiseGlyph18 } from "@still/ui/icons/nucleo-ui/RefreshClockwiseGlyph18";
import {
	type AnimationPlaybackControls,
	animate,
	motion,
	useMotionValue,
	useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState } from "react";

import { RollingLabel } from "@/components/ui/rolling-label";

/** Degrees per second while spinning. */
const SPIN_SPEED = 420;
/** Never stop on less than this, or the slowdown looks like a jolt. */
const MIN_COAST_DEGREES = 90;
const DONE_MS = 1600;

/**
 * Button for slow work that repeats. The arrows spin while `busy`, coast to a
 * stop instead of halting, then a check shows if the work went through.
 */
export function SyncButton({
	busy,
	syncedAt,
	label,
	busyLabel,
	doneLabel,
	className,
	disabled = false,
	onClick,
}: {
	busy: boolean;
	/** Changes when a run goes through; a failed run leaves it alone. */
	syncedAt: string | null;
	label: string;
	busyLabel: string;
	doneLabel: string;
	className?: string;
	disabled?: boolean;
	onClick: () => void;
}) {
	const reduceMotion = useReducedMotion();
	const rotate = useMotionValue(0);
	const spin = useRef<AnimationPlaybackControls | null>(null);
	const startedFrom = useRef<string | null | undefined>(undefined);
	/** `slowing` keeps the busy label up until the arrows stop. */
	const [phase, setPhase] = useState<"idle" | "slowing" | "done">("idle");
	const isDone = phase === "done";

	useEffect(() => {
		if (busy) {
			startedFrom.current = syncedAt;
			setPhase("slowing");
			if (reduceMotion) return;
			const from = rotate.get() % 360;
			rotate.jump(from);
			spin.current = animate(rotate, from + 360, {
				duration: 360 / SPIN_SPEED,
				ease: "linear",
				repeat: Number.POSITIVE_INFINITY,
			});
			return;
		}
		if (startedFrom.current === undefined) return;
		const wentThrough = startedFrom.current !== syncedAt;
		startedFrom.current = undefined;

		spin.current?.stop();
		const at = rotate.get();
		const next = Math.ceil(at / 360) * 360;
		const target = next - at < MIN_COAST_DEGREES ? next + 360 : next;
		spin.current = animate(rotate, target, {
			duration: reduceMotion ? 0 : (3 * (target - at)) / SPIN_SPEED,
			ease: [0.33, 1, 0.68, 1],
			onComplete: () => setPhase(wentThrough ? "done" : "idle"),
		});
	}, [busy, syncedAt, reduceMotion, rotate]);

	useEffect(() => () => spin.current?.stop(), []);

	useEffect(() => {
		if (!isDone) return;
		const timer = window.setTimeout(() => setPhase("idle"), DONE_MS);
		return () => window.clearTimeout(timer);
	}, [isDone]);

	return (
		<button
			type="button"
			className={className}
			disabled={disabled}
			aria-busy={busy}
			aria-disabled={busy || undefined}
			onClick={() => {
				if (!busy) onClick();
			}}
		>
			{isDone ? (
				<CircleCheckGlyph18 aria-hidden className="size-4 shrink-0" />
			) : (
				<motion.span className="flex size-4 shrink-0" style={{ rotate }}>
					<RefreshClockwiseGlyph18 aria-hidden className="size-4" />
				</motion.span>
			)}
			<span aria-live="polite">
				<RollingLabel
					text={
						busy || phase === "slowing" ? busyLabel : isDone ? doneLabel : label
					}
				/>
			</span>
		</button>
	);
}
