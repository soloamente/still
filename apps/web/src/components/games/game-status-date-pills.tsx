"use client";

import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId } from "react";

import { LogWatchedDatePicker } from "@/components/log/log-watched-date-picker";
import {
	LOG_RATING_MORPH_TRANSITION,
	logRatingBlurSwap,
} from "@/lib/log-rating-motion";

export type GameLogStatus = "playing" | "finished" | "dropped";

const STATUSES: {
	id: GameLogStatus;
	label: string;
	/** What the date means for this status (screen readers). */
	dateLabel: string;
}[] = [
	{ id: "playing", label: "Playing", dateLabel: "Started playing on" },
	{ id: "finished", label: "Finished", dateLabel: "Finished on" },
	{ id: "dropped", label: "Dropped", dateLabel: "Dropped on" },
];

/**
 * **Playing · Finished · Dropped** where the selected status carries its date
 * (`Playing · Today ▾` = started today). The active pill grows to fit the
 * date with the sheet's morph timing; the others stay label-only.
 */
export function GameStatusDatePills({
	status,
	onStatusChange,
	date,
	onDateChange,
	popoverPositionerClassName,
	className,
}: {
	status: GameLogStatus;
	onStatusChange: (next: GameLogStatus) => void;
	/** `YYYY-MM-DD` — when the selected status happened. */
	date: string;
	onDateChange: (ymd: string) => void;
	popoverPositionerClassName?: string;
	className?: string;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const groupId = useId();
	const dateInputId = `${groupId}-date`;
	const layoutTransition = reduceMotion
		? { duration: 0 }
		: LOG_RATING_MORPH_TRANSITION;

	return (
		<div
			role="toolbar"
			aria-label="Game status"
			className={cn(
				"flex items-center gap-0.5 rounded-full bg-card p-1",
				className,
			)}
		>
			{STATUSES.map((option) => {
				const active = option.id === status;
				return (
					<motion.div
						key={option.id}
						layout
						transition={layoutTransition}
						className="relative flex items-center rounded-full"
					>
						{active ? (
							<motion.span
								layoutId={`${groupId}-active`}
								transition={layoutTransition}
								className="absolute inset-0 rounded-full bg-background"
								aria-hidden
							/>
						) : null}
						<button
							type="button"
							aria-pressed={active}
							className={cn(
								"relative h-9 rounded-full px-3.5 font-medium text-sm transition-colors duration-200 ease-out motion-reduce:transition-none",
								active
									? "pr-1.5 text-foreground"
									: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
							)}
							onClick={() => onStatusChange(option.id)}
						>
							{option.label}
						</button>
						<AnimatePresence initial={false} mode="popLayout">
							{active ? (
								<motion.span
									key={option.id}
									className="relative flex items-center pr-1"
									{...(reduceMotion ? {} : logRatingBlurSwap)}
									transition={LOG_RATING_MORPH_TRANSITION}
								>
									<label htmlFor={dateInputId} className="sr-only">
										{option.dateLabel}
									</label>
									<LogWatchedDatePicker
										id={dateInputId}
										variant="pill"
										value={date}
										onChange={onDateChange}
										popoverPositionerClassName={popoverPositionerClassName}
										triggerClassName="h-7 bg-card px-2.5"
									/>
								</motion.span>
							) : null}
						</AnimatePresence>
					</motion.div>
				);
			})}
		</div>
	);
}
