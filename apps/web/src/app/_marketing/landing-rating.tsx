"use client";

import { cn } from "@still/ui/lib/utils";
import dynamic from "next/dynamic";
import { useState } from "react";

// Its own chunk: the slider's effects should not weigh on the first load.
const LogRatingHeroSlider = dynamic(() =>
	import("@/components/log/log-rating-hero-slider").then(
		(module) => module.LogRatingHeroSlider,
	),
);

/** The app's rating slider in the same lighter tile Quick Log puts it in. */
export function LandingRating({
	start,
	onRate,
	ariaLabel,
	showEndLabels = true,
	className,
}: {
	/** Leave out to begin without a score. */
	start?: number;
	onRate?: (rating: number) => void;
	ariaLabel?: string;
	showEndLabels?: boolean;
	className?: string;
}) {
	const [rating, setRating] = useState<number | null>(start ?? null);
	return (
		<div className={cn("rounded-[1.75rem] bg-background p-3", className)}>
			<LogRatingHeroSlider
				sweepAtEnds
				value={rating ?? 0}
				isUnrated={rating == null}
				onChange={(next) => {
					setRating(next);
					onRate?.(next);
				}}
				ariaLabel={ariaLabel}
				showEndLabels={showEndLabels}
			/>
		</div>
	);
}
