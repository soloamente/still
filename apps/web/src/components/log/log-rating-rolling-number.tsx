"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import "@/components/log/log-rating-rolling-number.css";

type RollDirection = "up" | "down" | null;

/**
 * One digit. How it enters is fixed when it mounts, so a digit that stays put
 * never rolls again when its neighbour changes.
 */
function RollingDigit({ char, enter }: { char: string; enter: RollDirection }) {
	const [entrance] = useState(enter);
	return (
		<span
			className={cn(
				"inline-block",
				entrance === "up" && "log-rating-digit--up",
				entrance === "down" && "log-rating-digit--down",
			)}
		>
			{char}
		</span>
	);
}

/**
 * Score text whose changed characters roll in vertically (from below when the
 * score rises, from above when it falls). Each slot is keyed by its character,
 * so only changed digits animate; the old character is replaced at once, which
 * keeps fast drags from stacking exit animations. The roll is plain CSS, so a
 * drag that changes a digit every frame stays smooth on slow computers. Slots are keyed from the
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
	const direction = value >= prevValueRef.current ? "up" : "down";
	const enter = mountedRef.current && !reduceMotion ? direction : null;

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
						<RollingDigit key={char} char={char} enter={enter} />
					</span>
				);
			})}
		</span>
	);
}
