"use client";

import { cn } from "@still/ui/lib/utils";
import { useReducedMotion } from "motion/react";
import Link from "next/link";

import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import {
	arrangeCenterOut,
	barHeightRatio,
	columnFade,
	type RankTone,
	rankOrdinal,
	rankTone,
} from "@/lib/month-recap-bar-layout";
import type { MonthRecapEntry } from "@/lib/month-recap-types";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";

/** Space above each bar for rank, portrait, name and handle. */
const META_HEIGHT = "7.25rem";
/** Tallest count label plus its top padding — shorter bars would clip the number. */
const MIN_BAR_HEIGHT = "3.75rem";

/** Bar wash: the medal colour at the top, fully transparent at the panel floor. */
const BAR_FILL: Record<RankTone, string> = {
	gold: "linear-gradient(180deg, oklch(0.74 0.15 88) 0%, transparent 100%)",
	silver: "linear-gradient(180deg, oklch(0.93 0 0) 0%, transparent 100%)",
	bronze: "linear-gradient(180deg, oklch(0.68 0.16 55) 0%, transparent 100%)",
	neutral:
		"linear-gradient(180deg, color-mix(in oklab, var(--foreground) 34%, transparent) 0%, transparent 100%)",
};

const COUNT_CLASS: Record<RankTone, string> = {
	gold: "text-[oklch(0.95_0.09_95)]",
	silver: "text-[oklch(0.3_0_0)]",
	bronze: "text-[oklch(0.92_0.08_70)]",
	neutral: "text-foreground/75",
};

const RANK_LABEL_CLASS: Record<RankTone, string> = {
	gold: "text-[oklch(0.82_0.15_90)]",
	silver: "text-foreground",
	bronze: "text-[oklch(0.75_0.15_55)]",
	neutral: "text-muted-foreground",
};

function PodiumColumn({
	entry,
	maxCount,
	fade,
	order,
	isFront,
	countNoun,
}: {
	entry: MonthRecapEntry;
	maxCount: number;
	fade: number;
	/** Distance from the center column — bars grow center-out. */
	order: number;
	isFront: boolean;
	countNoun: (count: number) => string;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const tone = rankTone(entry.rank);
	const ratio = barHeightRatio(entry.count, maxCount);
	const isPodium = entry.rank <= 3;
	const name = entry.displayName?.trim() || entry.handle;
	const portraitPx = entry.rank === 1 ? 48 : isPodium ? 40 : 34;
	const grown = isFront || reduceMotion;

	return (
		<li className="flex h-full min-w-0 max-w-[6.5rem] flex-1 flex-col items-center justify-end">
			<div
				className="flex w-full flex-col items-center justify-end gap-1 pb-2 text-center motion-safe:transition-opacity motion-safe:duration-500"
				style={{
					minHeight: META_HEIGHT,
					opacity: grown ? 1 : 0,
					transitionDelay:
						grown && !reduceMotion ? `${180 + order * 60}ms` : "0ms",
				}}
			>
				<span
					className={cn(
						"font-medium text-[10px] tabular-nums",
						RANK_LABEL_CLASS[tone],
					)}
				>
					{rankOrdinal(entry.rank)}
				</span>
				<Link
					href={`/profile/${entry.handle}`}
					className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-foreground/60"
					aria-label={`${name}, ${rankOrdinal(entry.rank)}, ${entry.count} ${countNoun(entry.count)}`}
				>
					<PatronPortraitWithAura
						handle={entry.handle}
						avatarUrl={entry.image}
						name={name}
						className="rounded-full bg-background object-cover font-medium text-foreground"
						width={portraitPx}
						height={portraitPx}
						isAnimated={inferAnimatedFromProfileUrl(
							entry.image,
							entry.avatarIsAnimated,
						)}
						planTier={entry.planTier}
						staffRole={entry.staffRole}
					/>
				</Link>
				<span className="mt-0.5 hidden w-full flex-col sm:flex">
					<span className="w-full truncate font-medium text-[11px] text-foreground leading-tight">
						{name}
					</span>
					<span className="w-full truncate text-[10px] text-muted-foreground leading-tight">
						@{entry.handle}
					</span>
				</span>
			</div>
			{/* Height (not scale) grows, so the rank/name block above rides up with the bar. */}
			<div
				aria-hidden
				className="relative flex w-full justify-center overflow-hidden rounded-t-[0.9rem] pt-4 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:transition-[height] motion-safe:duration-700"
				style={{
					height: grown
						? `max(${MIN_BAR_HEIGHT}, calc((100% - ${META_HEIGHT}) * ${ratio}))`
						: 0,
					transitionDelay:
						grown && !reduceMotion ? `${180 + order * 60}ms` : "0ms",
				}}
			>
				{/* Only the wash fades with distance from the center — names and counts stay legible. */}
				<span
					aria-hidden
					className="absolute inset-0"
					style={{ backgroundImage: BAR_FILL[tone], opacity: fade }}
				/>
				<span
					className={cn(
						"relative font-semibold tabular-nums leading-none",
						entry.rank === 1 ? "text-3xl sm:text-4xl" : "text-xl sm:text-3xl",
						COUNT_CLASS[tone],
					)}
				>
					{entry.count}
				</span>
			</div>
		</li>
	);
}

/**
 * Community highlights podium — up to nine patrons as bars, 1st centered and
 * the rest fanning out, heights by count. Bars grow when the card reaches the front.
 */
export function MonthRecapBarPodium({
	entries,
	isFront,
	countNoun,
	label,
}: {
	entries: MonthRecapEntry[];
	isFront: boolean;
	countNoun: (count: number) => string;
	label: string;
}) {
	const columns = arrangeCenterOut(entries);
	const maxCount = Math.max(...entries.map((entry) => entry.count), 0);
	const center = (columns.length - 1) / 2;

	return (
		<ol
			aria-label={label}
			className="flex h-[19rem] w-full items-end justify-center gap-1 sm:h-[20rem] sm:gap-1.5"
		>
			{columns.map((entry, index) =>
				entry ? (
					<PodiumColumn
						key={entry.userId}
						entry={entry}
						maxCount={maxCount}
						fade={columnFade(index - center)}
						order={Math.abs(index - center)}
						isFront={isFront}
						countNoun={countNoun}
					/>
				) : (
					// Balancing slot for even boards — keeps 1st on the center axis.
					<li
						key="balance-spacer"
						aria-hidden
						className="h-full min-w-0 max-w-[6.5rem] flex-1"
					/>
				),
			)}
		</ol>
	);
}
