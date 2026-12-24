"use client";

/** Adapted from uibrik's free copy and follow buttons (MIT, `uibrik-license.txt`). */

import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ComponentType, SVGProps } from "react";
import useMeasure from "react-use-measure";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export type RollingLabelIcon = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * Icon and text for a button that changes state. The old words roll up as the
 * new ones roll in, one icon turns into the next, and the width eases between
 * them, so the button never snaps. Put it inside any pill button.
 */
export function RollingLabel({
	text,
	icon: Icon,
	iconClassName,
	className,
}: {
	text: string;
	icon?: RollingLabelIcon;
	iconClassName?: string;
	className?: string;
}) {
	const reduceMotion = useReducedMotion();
	const [ref, { width }] = useMeasure({ offsetSize: true });
	const transition = { duration: reduceMotion ? 0 : 0.28, ease: EASE_OUT };

	return (
		<motion.span
			className="block overflow-hidden"
			initial={false}
			animate={{ width: width || "auto" }}
			transition={transition}
		>
			<span
				ref={ref}
				className={cn("flex w-max items-center gap-2 pr-px", className)}
			>
				{Icon ? (
					<span className="relative grid size-4 shrink-0 place-items-center">
						<AnimatePresence initial={false}>
							<motion.span
								key={Icon.name}
								className="absolute inset-0"
								initial={{ opacity: 0, scale: 0.5 }}
								animate={{ opacity: 1, scale: 1 }}
								exit={{ opacity: 0, scale: 0.5 }}
								transition={transition}
							>
								<Icon aria-hidden className={cn("size-4", iconClassName)} />
							</motion.span>
						</AnimatePresence>
					</span>
				) : null}
				<span className="relative overflow-hidden">
					<AnimatePresence mode="popLayout" initial={false}>
						<motion.span
							key={text}
							className="block whitespace-nowrap"
							initial={{ y: "100%", opacity: 0, filter: "blur(2px)" }}
							animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
							exit={{ y: "-100%", opacity: 0, filter: "blur(2px)" }}
							transition={transition}
						>
							{text}
						</motion.span>
					</AnimatePresence>
				</span>
			</span>
		</motion.span>
	);
}
