"use client";

import { cn } from "@still/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";

import { LogRatingHeroSlider } from "@/components/log/log-rating-hero-slider";
import {
	LOG_CATEGORIES,
	type LogCategoryKey,
	type LogCategoryRatings,
	suggestedOverallFromCategories,
} from "@/lib/log-category-ratings";
import {
	clampLogRatingDisplay,
	formatLogRatingDisplay,
	logRatingToDisplay,
	logRatingToStored,
} from "@/lib/log-rating";
import {
	LOG_RATING_MORPH_TRANSITION,
	LOG_RATING_STAGGER_S,
	logRatingBlurSwap,
} from "@/lib/log-rating-motion";

/** Sets one category (stored tenths); a score of 0 clears it — skipped categories are never stored. */
function withCategory(
	ratings: LogCategoryRatings,
	key: LogCategoryKey,
	display: number,
): LogCategoryRatings {
	const tenths = logRatingToStored(display);
	const rest = Object.fromEntries(
		Object.entries(ratings).filter(([k]) => k !== key),
	) as LogCategoryRatings;
	return tenths == null || tenths <= 0 ? rest : { ...rest, [key]: tenths };
}

/**
 * **Advanced rating** in the Quick Log sheet — rate the title per category
 * (Plot, Acting, …) before saving. Optional and collapsed by default, with no
 * card of its own until opened, so it never reads as part of the overall score.
 * The average of the rated categories can be applied to it in one tap.
 */
export function LogAdvancedRating({
	ratings,
	onRatingsChange,
	overallDisplay,
	onUseAverage,
	className,
}: {
	/** Rated categories as stored tenths (0–100). */
	ratings: LogCategoryRatings;
	onRatingsChange: (next: LogCategoryRatings) => void;
	/** Current overall on 0–10, to hide **Use as my rating** when it already matches. */
	overallDisplay: number | null;
	onUseAverage: (display: number) => void;
	className?: string;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const regionId = useId();
	const [open, setOpen] = useState(false);

	const ratedCount = Object.keys(ratings).length;
	const average = suggestedOverallFromCategories(ratings);
	const canUseAverage =
		average != null &&
		(overallDisplay == null ||
			clampLogRatingDisplay(overallDisplay) !== average);

	return (
		<div className={cn("w-full", className)}>
			<button
				type="button"
				className="flex min-h-12 w-full items-center gap-1.5 rounded-[1.75rem] px-4 text-left font-medium text-[15px] text-foreground/85 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none [@media(hover:hover)]:hover:text-foreground"
				aria-expanded={open}
				aria-controls={regionId}
				onClick={() => setOpen((v) => !v)}
			>
				Advanced rating
				<ChevronDown
					aria-hidden
					className={cn(
						"size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
						open && "rotate-180",
					)}
				/>
				<AnimatePresence initial={false} mode="popLayout">
					<motion.span
						key={ratedCount}
						className="ml-auto font-normal text-muted-foreground text-sm tabular-nums"
						{...(reduceMotion ? {} : logRatingBlurSwap)}
						transition={LOG_RATING_MORPH_TRANSITION}
					>
						{ratedCount > 0
							? `${ratedCount} of ${LOG_CATEGORIES.length} rated`
							: "Optional"}
					</motion.span>
				</AnimatePresence>
			</button>

			<AnimatePresence initial={false}>
				{open ? (
					<motion.div
						id={regionId}
						key="advanced-rating-body"
						initial={reduceMotion ? false : { height: 0, opacity: 0 }}
						animate={{ height: "auto", opacity: 1 }}
						exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
						transition={LOG_RATING_MORPH_TRANSITION}
						className="overflow-hidden rounded-[1.75rem] bg-background"
					>
						<p className="text-pretty px-4 pt-4 pb-3 text-muted-foreground text-sm">
							Rate any parts you like. Your overall rating won't change.
						</p>
						<ul className="flex flex-col gap-2 px-3 pb-3">
							{LOG_CATEGORIES.map(({ key, label }, index) => {
								const stored = ratings[key];
								return (
									<motion.li
										key={key}
										className="flex items-center gap-3"
										initial={reduceMotion ? false : logRatingBlurSwap.initial}
										animate={logRatingBlurSwap.animate}
										transition={{
											...LOG_RATING_MORPH_TRANSITION,
											delay: reduceMotion ? 0 : index * LOG_RATING_STAGGER_S,
										}}
									>
										<span className="w-24 shrink-0 pl-1 text-foreground/80 text-sm">
											{label}
										</span>
										<LogRatingHeroSlider
											size="sm"
											showEndLabels={false}
											ariaLabel={label}
											className="min-w-0 flex-1"
											isUnrated={stored == null}
											value={logRatingToDisplay(stored ?? null) ?? 0}
											onChange={(next) =>
												onRatingsChange(withCategory(ratings, key, next))
											}
										/>
									</motion.li>
								);
							})}
						</ul>
						<AnimatePresence initial={false}>
							{average != null ? (
								<motion.div
									key="advanced-rating-average"
									className="flex items-center justify-between gap-3 overflow-hidden px-4 text-sm"
									initial={
										reduceMotion
											? false
											: { height: 0, opacity: 0, filter: "blur(4px)" }
									}
									animate={{ height: "auto", opacity: 1, filter: "blur(0px)" }}
									exit={
										reduceMotion
											? { opacity: 0 }
											: { height: 0, opacity: 0, filter: "blur(4px)" }
									}
									transition={LOG_RATING_MORPH_TRANSITION}
								>
									<div className="flex w-full items-center justify-between gap-3 pb-3">
										<span className="text-muted-foreground">
											Average{" "}
											<span className="font-semibold text-foreground tabular-nums">
												{formatLogRatingDisplay(average)}
											</span>
										</span>
										{canUseAverage ? (
											<button
												type="button"
												className="inline-flex min-h-9 items-center rounded-full bg-card px-4 font-medium text-foreground text-sm transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:transition-none"
												onClick={() => onUseAverage(average)}
											>
												Use as my rating
											</button>
										) : null}
									</div>
								</motion.div>
							) : null}
						</AnimatePresence>
					</motion.div>
				) : null}
			</AnimatePresence>
		</div>
	);
}
