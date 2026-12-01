"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import IconHeart from "@still/ui/icons/heart";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode, Ref } from "react";

import { LogWatchedDatePicker } from "@/components/log/log-watched-date-picker";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import type { HomeVenue } from "@/lib/home-venue";
import {
	LOG_RATING_MORPH_TRANSITION,
	logRatingBlurSwap,
} from "@/lib/log-rating-motion";

const VENUE_OPTIONS = [
	{ id: "theaters", label: "In cinema" },
	{ id: "streaming", label: "At home" },
] as const satisfies readonly { id: HomeVenue; label: string }[];

/**
 * Figma frame 305 row under the rating slider: **Saw [Today ▾]** ·
 * **In cinema | At home** · favorite heart. Series skip the venue toggle —
 * they are only watched at home. Games pass **Played** as the date label and
 * their status chips as `children` instead of the venue toggle.
 */
export function QuickLogRatingMetaRow({
	rowRef,
	dateLabel = "Saw",
	dateInputId = "quick-log-date",
	watchedDate,
	onWatchedDateChange,
	venue = "streaming",
	onVenueChange,
	showVenue = false,
	liked = false,
	onToggleLiked,
	showFavorite = false,
	popoverPositionerClassName,
	children,
	className,
}: {
	/** Comb-lift hover host in the Quick Log sheet. */
	rowRef?: Ref<HTMLDivElement>;
	/** Word before the date pill — **Saw** for films/series, **Played** for games. */
	dateLabel?: string;
	dateInputId?: string;
	watchedDate: string;
	onWatchedDateChange: (ymd: string) => void;
	venue?: HomeVenue;
	onVenueChange?: (next: HomeVenue) => void;
	/** `false` for series (always at home) and games. */
	showVenue?: boolean;
	liked?: boolean;
	onToggleLiked?: () => void;
	/** `false` when the title is already a favorite on a rewatch. */
	showFavorite?: boolean;
	popoverPositionerClassName?: string;
	/** Extra controls after the date pill (game status chips). */
	children?: ReactNode;
	className?: string;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const favoriteLabel = liked ? "Remove favorite" : "Mark as favorite";

	return (
		<div
			ref={rowRef}
			className={cn(
				"quick-log-meta-row t-avatar-group flex flex-wrap items-center gap-2 px-1.5",
				className,
			)}
		>
			<div className="t-avatar flex items-center gap-3 rounded-full bg-card py-1 pr-1 pl-4">
				<label htmlFor={dateInputId} className="text-foreground/80 text-sm">
					{dateLabel}
				</label>
				<LogWatchedDatePicker
					id={dateInputId}
					variant="pill"
					value={watchedDate}
					onChange={onWatchedDateChange}
					popoverPositionerClassName={popoverPositionerClassName}
				/>
			</div>

			{children}

			<AnimatePresence initial={false} mode="popLayout">
				{showVenue && onVenueChange ? (
					<motion.fieldset
						key="venue"
						className="t-avatar m-0 border-0 p-0"
						{...(reduceMotion ? {} : logRatingBlurSwap)}
						transition={LOG_RATING_MORPH_TRANSITION}
					>
						<legend className="sr-only">Where did you watch?</legend>
						<SegmentedPillToolbar
							layoutId="quick-log-venue-pill"
							aria-label="Watch venue"
							value={venue}
							onChange={onVenueChange}
							className="bg-card"
							indicatorClassName="bg-background"
							options={VENUE_OPTIONS}
						/>
					</motion.fieldset>
				) : null}
			</AnimatePresence>

			{showFavorite && onToggleLiked ? (
				<div className="t-avatar ml-auto">
					<TooltipProvider delay={0} closeDelay={80}>
						<DetailIconTooltip label={favoriteLabel}>
							<DetailMotionButton
								className={cn(
									"inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-card transition-colors duration-200 ease-out motion-reduce:transition-none",
									!liked && DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
									liked && "bg-foreground text-background",
								)}
								aria-pressed={liked}
								aria-label={favoriteLabel}
								onClick={onToggleLiked}
							>
								<span
									className="t-icon-swap"
									data-state={liked ? "b" : "a"}
									aria-hidden
								>
									<span className="t-icon" data-icon="a">
										<IconHeart className="size-5" aria-hidden />
									</span>
									<span className="t-icon" data-icon="b">
										<IconHeartFilled className="size-5" aria-hidden />
									</span>
								</span>
							</DetailMotionButton>
						</DetailIconTooltip>
					</TooltipProvider>
				</div>
			) : null}
		</div>
	);
}
