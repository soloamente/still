"use client";

import { cn } from "@still/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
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
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";

/** What the patron has scored so far, in stored tenths. `null` = no overall yet. */
export type TodayPickRating = {
	overall: number | null;
	categories: LogCategoryRatings;
};

export const EMPTY_TODAY_PICK_RATING: TodayPickRating = {
	overall: null,
	categories: {},
};

type RatingScope = "overall" | LogCategoryKey;

const SCOPES: readonly { key: RatingScope; label: string }[] = [
	{ key: "overall", label: "Overall" },
	...LOG_CATEGORIES,
];

/**
 * Rating for a film just logged from its suggestion card: one slider, and pills
 * that pick what it scores. The host owns the value and saves it.
 */
export function TodayPickHowWasIt({
	rating,
	averageRating,
	onChange,
}: {
	rating: TodayPickRating;
	/** Community average on 0–10 display: a faint band inside the slider track. */
	averageRating?: number | null;
	onChange: (next: TodayPickRating) => void;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const groupName = useId();
	const [scope, setScope] = useState<RatingScope>("overall");
	const scoreOf = (key: RatingScope) =>
		(key === "overall" ? rating.overall : rating.categories[key]) ?? null;
	const score = scoreOf(scope);
	const scopeLabel = SCOPES.find(({ key }) => key === scope)?.label ?? "";

	const selectScope = (next: RatingScope) => {
		setScope(next);
		// Back on Overall with only categories scored: start from their average.
		if (next !== "overall" || rating.overall != null) return;
		const suggested = suggestedOverallFromCategories(rating.categories);
		if (suggested == null) return;
		trackSenseProductEvent("rating.suggestion_applied", {
			kind: "offer",
			ratedCount: Object.keys(rating.categories).length,
			surface: "today",
		});
		onChange({ ...rating, overall: logRatingToStored(suggested) });
	};

	const setScore = (display: number) => {
		const stored = logRatingToStored(display);
		if (scope === "overall") {
			onChange({ ...rating, overall: stored });
			return;
		}
		const { [scope]: _previous, ...rest } = rating.categories;
		// A category at 0 is skipped, never stored.
		onChange({
			...rating,
			categories: stored ? { ...rest, [scope]: stored } : rest,
		});
	};

	return (
		<fieldset className="suggestion-rate m-0 min-w-0 border-0 p-0">
			<legend className="sr-only">Rate this film</legend>
			<motion.div
				layoutScroll
				className="suggestion-rate-scopes"
				data-lenis-prevent-horizontal
				data-rail-no-drag
			>
				{SCOPES.map(({ key, label }) => {
					const scored = scoreOf(key);
					return (
						<label
							key={key}
							className={cn(
								"relative inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 font-medium text-sm transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-pure-white has-focus-visible:ring-inset motion-reduce:transition-none",
								scope === key
									? "text-pure-white"
									: "text-pure-white/65 [@media(hover:hover)]:hover:text-pure-white",
							)}
						>
							<input
								type="radio"
								name={groupName}
								className="sr-only"
								checked={scope === key}
								onChange={() => selectScope(key)}
								onFocus={(event) =>
									event.currentTarget.parentElement?.scrollIntoView({
										block: "nearest",
										inline: "nearest",
									})
								}
							/>
							{scope === key ? (
								<motion.span
									layoutId={`${groupName}-scope`}
									aria-hidden
									className="absolute inset-0 rounded-full bg-pure-white/18"
									transition={
										reduceMotion
											? { duration: 0 }
											: { type: "spring", duration: 0.4, bounce: 0.16 }
									}
								/>
							) : null}
							<span className="relative">{label}</span>
							{scored != null ? (
								<span className="relative tabular-nums opacity-70">
									{formatLogRatingDisplay(logRatingToDisplay(scored) ?? 0)}
								</span>
							) : null}
						</label>
					);
				})}
			</motion.div>
			<div data-unrated={score == null ? "" : undefined}>
				<LogRatingHeroSlider
					// A new scope starts at its own score instead of sliding over from the last.
					key={scope}
					ariaLabel={scope === "overall" ? "Your rating" : scopeLabel}
					value={clampLogRatingDisplay(logRatingToDisplay(score) ?? 0)}
					onChange={setScore}
					averageRating={scope === "overall" ? averageRating : null}
				/>
			</div>
		</fieldset>
	);
}
