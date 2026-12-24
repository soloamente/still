"use client";

import { BookmarkGlyph18 } from "@still/ui/icons/nucleo-ui/BookmarkGlyph18";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ComponentProps, useEffect, useState } from "react";

import { SuggestionMoreMenu } from "@/components/home/suggestion-more-menu";
import {
	EMPTY_TODAY_PICK_RATING,
	TodayPickHowWasIt,
	type TodayPickRating,
} from "@/components/home/today-pick-how-was-it";
import { LOG_CATEGORIES } from "@/lib/log-category-ratings";
import {
	LOG_RATING_STAGGER_S,
	logRatingBlurSwap,
} from "@/lib/log-rating-motion";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";
import { patchLog } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";
import { dispatchTodayWeekRefresh } from "@/lib/today-week-pulse";

export const SUGGESTION_PRIMARY_BUTTON_CLASSNAME =
	"suggestion-save inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-pure-white px-5 font-semibold text-absolute-black text-sm outline-none transition-[transform,opacity] duration-200 ease-out focus-visible:ring-2 focus-visible:ring-pure-white focus-visible:ring-offset-2 focus-visible:ring-offset-absolute-black active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none";

/** Opens upward with the same weight as the button springs in the CSS. */
const GROW_SPRING = { type: "spring", duration: 0.5, bounce: 0.14 } as const;

/**
 * `choose`: watchlist and more. `rate`: the film was just logged, so the same two
 * buttons become Save and Skip. `done`: finished with nothing left to rate.
 */
export type SuggestionStep = "choose" | "rate" | "done";

export function SuggestionActions({
	step,
	logId,
	averageRating,
	watchlistBusy,
	menu,
	onAddToWatchlist,
	onRated,
	onNext,
}: {
	step: SuggestionStep;
	/** `null` while the log is still being saved. */
	logId: string | null;
	averageRating: number | null;
	watchlistBusy: boolean;
	menu: Omit<ComponentProps<typeof SuggestionMoreMenu>, "onSkip">;
	onAddToWatchlist: () => void;
	/** Rating saved or skipped. */
	onRated: () => void;
	onNext: () => void;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const [rating, setRating] = useState<TodayPickRating>(
		EMPTY_TODAY_PICK_RATING,
	);
	const [saving, setSaving] = useState(false);
	const isRating = step === "rate";
	const hasRating =
		rating.overall != null || Object.keys(rating.categories).length > 0;

	useEffect(() => {
		if (isRating) return;
		setRating(EMPTY_TODAY_PICK_RATING);
		setSaving(false);
	}, [isRating]);

	async function saveRating(id: string) {
		setSaving(true);
		try {
			const result = await patchLog(id, {
				...(rating.overall != null ? { rating: rating.overall } : {}),
				categoryRatings: rating.categories,
			});
			if (!result.ok) throw new Error("rating patch failed");
			for (const { key } of LOG_CATEGORIES) {
				if (rating.categories[key] == null) continue;
				trackSenseProductEvent("rating.category_saved", {
					category: key,
					surface: "today",
				});
			}
			// "N rated" on the week card moves with this.
			dispatchTodayWeekRefresh();
			onRated();
		} catch (error) {
			console.error("[today] rating save failed", error);
			setSaving(false);
			toast.failed("Couldn't save your rating", () => saveRating(id));
		}
	}

	const primary = {
		choose: {
			label: "Add to watchlist",
			disabled: watchlistBusy,
			onClick: onAddToWatchlist,
		},
		rate: {
			label: "Save rating",
			disabled: !hasRating || !logId || saving,
			onClick: () => {
				if (logId) void saveRating(logId);
			},
		},
		done: { label: "Next suggestion", disabled: false, onClick: onNext },
	}[step];
	const swap = reduceMotion ? {} : logRatingBlurSwap;

	return (
		<div className="suggestion-step">
			<AnimatePresence initial={false}>
				{isRating ? (
					<motion.div
						key="rate"
						className="suggestion-grow"
						initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
						animate={{ height: "auto", opacity: 1 }}
						exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
						transition={reduceMotion ? { duration: 0.15 } : GROW_SPRING}
					>
						<TodayPickHowWasIt
							rating={rating}
							averageRating={averageRating}
							onChange={setRating}
						/>
					</motion.div>
				) : null}
			</AnimatePresence>
			<div className="suggestion-actions" data-step={step}>
				<button
					type="button"
					aria-label={primary.label}
					className={SUGGESTION_PRIMARY_BUTTON_CLASSNAME}
					disabled={primary.disabled}
					onClick={primary.onClick}
				>
					<AnimatePresence initial={false} mode="popLayout">
						<motion.span
							key={step}
							className="inline-flex items-center gap-2"
							{...swap}
							transition={{ duration: 0.22, delay: LOG_RATING_STAGGER_S }}
						>
							{step === "choose" ? (
								<>
									<BookmarkGlyph18 aria-hidden />
									<span>
										Add
										<span className="suggestion-save-rest">
											<span> to watchlist</span>
										</span>
									</span>
								</>
							) : (
								primary.label
							)}
						</motion.span>
					</AnimatePresence>
				</button>
				{step === "done" ? null : (
					<SuggestionMoreMenu
						{...menu}
						onSkip={isRating && !saving ? onRated : null}
						isRating={isRating}
					/>
				)}
			</div>
		</div>
	);
}
