"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";

/** From the warmth-slider reference: a changed digit rolls in fast with a light blur. */
const ROLL_TRANSITION = { duration: 0.16, ease: [0.22, 1, 0.36, 1] } as const;
const ROLL_BLUR = "blur(3px)";

/**
 * Score text whose changed characters roll in vertically (from below when the
 * score rises, from above when it falls). Each slot is keyed by its character,
 * so only changed digits animate; the old character is replaced at once, which
 * keeps fast drags from stacking exit animations. Slots are keyed from the
 * right so `9.9 → 10` keeps the last digit in place. No motion under reduced
 * motion or on first paint.
 */
export function LogRatingRollingNumber({
	value,
	label,
	reduceMotion,
	className,
}: {
	value: number;
	label: string;
	reduceMotion: boolean;
	className?: string;
}) {
	const prevValueRef = useRef(value);
	const mountedRef = useRef(false);
	const fromY = value >= prevValueRef.current ? "60%" : "-60%";
	const animateIn = mountedRef.current && !reduceMotion;

	useEffect(() => {
		prevValueRef.current = value;
		mountedRef.current = true;
	}, [value]);

	const chars = label.split("");
	return (
		<span className={className}>
			{chars.map((char, index) => {
				const slotFromRight = chars.length - 1 - index;
				return (
					<span key={slotFromRight} className="inline-flex overflow-y-clip">
						<motion.span
							key={char}
							className="inline-block"
							initial={
								animateIn ? { y: fromY, opacity: 0, filter: ROLL_BLUR } : false
							}
							animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
							transition={ROLL_TRANSITION}
						>
							{char}
						</motion.span>
					</span>
				);
			})}
		</span>
	);
}
