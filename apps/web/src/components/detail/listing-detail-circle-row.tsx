"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import type { MovieDetailFollowingRating } from "@/components/movie/movie-detail-following-ratings";
import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";

/** How many overlapping portraits the hero stack shows before “+N”. */
const CIRCLE_STACK_MAX = 5;

/** Hover / accessible label: who, and the score they gave (or favorite / logged). */
function circleEntryLabel(entry: MovieDetailFollowingRating): string {
	const score = formatStoredLogRatingDisplay(entry.rating);
	if (score != null) return `${entry.displayName} · ★ ${score}`;
	if (entry.liked) return `${entry.displayName} · Favorite`;
	return `${entry.displayName} · Logged`;
}

/** Each portrait is cut out of the pill with a canvas-colored gap, so overlaps read clearly. */
const CIRCLE_GAP_CLASS = "shadow-[0_0_0_3px_var(--background)]";

/**
 * Hero “From your circle” — overlapping portraits of followed patrons who logged
 * this title (latest score or favorite each, shown on hover). Plain portraits —
 * no plan-tier frame — so the stack stays tight. Each portrait opens that profile.
 * Hidden when nobody in the viewer's circle has logged it.
 */
export function ListingDetailCircleRow({
	entries,
	moreCount,
	className,
}: {
	entries: MovieDetailFollowingRating[];
	moreCount: number;
	className?: string;
}) {
	if (entries.length === 0) return null;

	const shown = entries.slice(0, CIRCLE_STACK_MAX);
	const overflow = moreCount + (entries.length - shown.length);

	return (
		<section
			className={cn("flex flex-col items-center gap-3", className)}
			aria-label="From your circle"
		>
			<p className="font-medium text-foreground text-sm">From your circle</p>
			<TooltipProvider delay={0} closeDelay={80}>
				<ul className="flex items-center rounded-full bg-background p-1">
					{shown.map((entry, i) => (
						<li key={entry.userId} className={cn(i > 0 && "-ml-2.5")}>
							<DetailIconTooltip label={circleEntryLabel(entry)}>
								<Link
									href={`/profile/${entry.handle}`}
									aria-label={circleEntryLabel(entry)}
									className={cn(
										"relative block size-9 overflow-hidden rounded-full bg-card outline-none transition-transform duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:-translate-y-0.5",
										CIRCLE_GAP_CLASS,
									)}
								>
									<PatronPortraitAvatar
										handle={entry.handle}
										avatarUrl={entry.image}
										name={entry.displayName}
										width={36}
										height={36}
										className="size-full rounded-full"
										isAnimated={inferAnimatedFromProfileUrl(
											entry.image,
											entry.avatarIsAnimated,
										)}
									/>
								</Link>
							</DetailIconTooltip>
						</li>
					))}
					{overflow > 0 ? (
						<li className="-ml-2.5">
							<span
								className={cn(
									"relative flex size-9 items-center justify-center rounded-full bg-card font-medium text-foreground/80 text-xs tabular-nums",
									CIRCLE_GAP_CLASS,
								)}
							>
								<span aria-hidden>+{overflow}</span>
								<span className="sr-only">
									{overflow} more people you follow logged this
								</span>
							</span>
						</li>
					) : null}
				</ul>
			</TooltipProvider>
		</section>
	);
}
