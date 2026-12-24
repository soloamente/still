"use client";

import type { PlanTierId } from "@still/plans";
import { Button } from "@still/ui/components/button";
import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";

import { CommunityCover } from "@/components/home/community-cover";
import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import {
	type CommunityStanding,
	ordinal,
	resolveCommunityStanding,
} from "@/lib/community-standing";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import type { StaffRole } from "@/lib/staff-role-labels";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

export type CommunityRankPatron = {
	rank: number;
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	planTier: PlanTierId;
	staffRole: StaffRole | null;
	count: number;
	posterPaths?: string[];
};

/** Words that differ between the film, show, episode and review boards. */
type CommunityRankBoardCopy = {
	/** "film" or "films" for a count. */
	countNoun: (count: number) => string;
	/** "View films" */
	ledgerCta: string;
};

const LEADER_COUNT = 3;
const ROW_POSTER_COUNT = 3;

function Portrait({
	patron,
	size,
	className,
}: {
	patron: CommunityRankPatron;
	size: number;
	className: string;
}) {
	return (
		<PatronPortraitWithAura
			handle={patron.handle}
			avatarUrl={patron.image}
			name={patron.displayName}
			className={cn("shrink-0 rounded-full bg-card object-cover", className)}
			width={size}
			height={size}
			isAnimated={inferAnimatedFromProfileUrl(
				patron.image,
				patron.avatarIsAnimated,
			)}
			planTier={patron.planTier}
			staffRole={patron.staffRole}
		/>
	);
}

/** Columns for one, two or three panels, so a quiet period stays centred. */
const STAGE_CLASS: Record<number, string> = {
	1: "mx-auto w-full max-w-sm sm:grid-cols-1",
	2: "mx-auto w-full max-w-2xl sm:grid-cols-[1fr_1.2fr]",
	3: "sm:grid-cols-[1fr_1.2fr_1fr]",
};

/** Read as 1st, 2nd, 3rd; from `sm` the leader moves to the middle. */
const PLACE_CLASS = [
	"col-span-2 sm:order-2",
	"sm:order-1",
	"sm:order-3",
] as const;

function RankPanel({
	patron,
	place,
	copy,
	isViewer,
	isLastAlone,
	onOpenLedger,
}: {
	patron: CommunityRankPatron;
	place: number;
	copy: CommunityRankBoardCopy;
	isViewer: boolean;
	/** Second of two: takes the full width on phones, with no third beside it. */
	isLastAlone: boolean;
	onOpenLedger: () => void;
}) {
	const reduceMotion = useReducedMotion();
	const isLeader = place === 0;
	const noun = copy.countNoun(patron.count);

	return (
		<motion.li
			className={cn(
				"group/rank relative flex min-w-0 flex-col items-center overflow-hidden rounded-[1.75rem] bg-background px-3 pb-3 text-center sm:px-4 sm:pb-4",
				PLACE_CLASS[place],
				isLastAlone && "col-span-2",
				"sm:col-span-1",
			)}
			initial={reduceMotion ? false : { opacity: 0, y: 14 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{
				duration: 0.32,
				delay: place * 0.05,
				ease: [0.165, 0.84, 0.44, 1],
			}}
		>
			<div
				aria-hidden
				className={cn(
					"-mx-4 flex justify-center gap-2 self-stretch overflow-hidden pt-4 [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent),linear-gradient(to_bottom,black_40%,transparent)]",
					isLeader ? "h-40 sm:h-52" : "h-28 sm:h-36",
				)}
			>
				{(patron.posterPaths ?? []).map((path) => {
					const src = tmdbPosterUrlFromPath(path, "w342");
					return src ? (
						<div
							key={path}
							className="relative aspect-2/3 h-full shrink-0 overflow-hidden rounded-xl bg-card transition-transform duration-500 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover/rank:-translate-x-2"
						>
							<CommunityCover src={src} sizes="140px" />
						</div>
					) : null;
				})}
			</div>

			<Link
				href={`/profile/${patron.handle}`}
				className={cn(
					"relative flex w-full min-w-0 flex-col items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45",
					isLeader ? "-mt-12 sm:-mt-14" : "-mt-9",
				)}
			>
				<Portrait
					patron={patron}
					size={isLeader ? 88 : 64}
					className={isLeader ? "size-22" : "size-16"}
				/>
				<span
					className={cn(
						"mt-3 max-w-full truncate font-semibold text-foreground leading-tight tracking-tight",
						isLeader ? "text-xl" : "text-base",
					)}
				>
					{patron.displayName}
				</span>
				<span className="max-w-full truncate text-muted-foreground text-sm">
					{ordinal(patron.rank)} · {isViewer ? "You" : `@${patron.handle}`}
				</span>
			</Link>

			<button
				type="button"
				onClick={onOpenLedger}
				aria-label={`${patron.count} ${noun}. ${copy.ledgerCta} from ${patron.displayName}`}
				className="mt-4 flex w-full flex-col items-center justify-center gap-1 rounded-2xl bg-card px-2 py-3 text-foreground transition-[background-color,scale] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45 active:scale-[0.98] motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10"
			>
				<span
					className={cn(
						"font-semibold tabular-nums leading-none tracking-tight",
						isLeader ? "text-5xl" : "text-3xl",
					)}
				>
					{patron.count.toLocaleString("en-GB")}
				</span>
				<span className="text-muted-foreground text-sm">{noun}</span>
			</button>
		</motion.li>
	);
}

function RankRow({
	patron,
	copy,
	isViewer,
	onOpenLedger,
}: {
	patron: CommunityRankPatron;
	copy: CommunityRankBoardCopy;
	isViewer: boolean;
	onOpenLedger: () => void;
}) {
	const posters = (patron.posterPaths ?? []).slice(0, ROW_POSTER_COUNT);
	const noun = copy.countNoun(patron.count);

	return (
		<li
			className={cn(
				"flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2",
				isViewer ? "bg-foreground/10" : "bg-background",
			)}
		>
			<span className="w-8 shrink-0 text-center font-medium text-muted-foreground text-sm tabular-nums">
				{patron.rank}
			</span>
			<Link
				href={`/profile/${patron.handle}`}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45"
			>
				<Portrait patron={patron} size={40} className="size-10" />
				<span className="flex min-w-0 flex-col leading-snug">
					<span className="truncate font-medium text-foreground text-sm">
						{patron.displayName}
					</span>
					<span className="truncate text-muted-foreground text-sm">
						{isViewer ? "You" : `@${patron.handle}`}
					</span>
				</span>
			</Link>
			{patron.count > 0 ? (
				<button
					type="button"
					onClick={onOpenLedger}
					aria-label={`${patron.count} ${noun}. ${copy.ledgerCta} from ${patron.displayName}`}
					className="flex min-h-12 shrink-0 items-center gap-3 rounded-xl py-1 pr-1 pl-2 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10"
				>
					<span className="hidden gap-1 sm:flex" aria-hidden>
						{posters.map((path) => {
							const src = tmdbPosterUrlFromPath(path, "w92");
							return src ? (
								<span
									key={path}
									className="relative block h-10 w-7 overflow-hidden rounded-md bg-card"
								>
									<CommunityCover src={src} sizes="28px" />
								</span>
							) : null;
						})}
					</span>
					<span className="min-w-10 text-right font-semibold text-foreground text-lg tabular-nums">
						{patron.count.toLocaleString("en-GB")}
					</span>
					<ChevronRightGlyph18
						className="size-3.5 text-muted-foreground"
						aria-hidden
					/>
				</button>
			) : (
				<span className="pr-8 text-muted-foreground text-sm tabular-nums">
					0<span className="sr-only"> {noun}</span>
				</span>
			)}
		</li>
	);
}

function standingSentence(
	{ rank, count, rival }: CommunityStanding,
	countNoun: (count: number) => string,
): string {
	const place = `You're ${ordinal(rank)} with ${count.toLocaleString("en-GB")} ${countNoun(count)}`;
	if (!rival) return `${place}.`;
	if (rival.gap === 0) return `${place}, level with ${rival.name}.`;
	const side = rival.position === "ahead" ? "behind" : "ahead of";
	return `${place}, ${rival.gap.toLocaleString("en-GB")} ${side} ${rival.name}.`;
}

/**
 * One board for every rank: the first three as panels of what they've been
 * watching, the viewer's own standing, then everyone else.
 */
export function CommunityRankBoard<T extends CommunityRankPatron>({
	patrons,
	viewerUserId,
	offPageViewer = null,
	countNoun,
	ledgerCta,
	zeroCountSentence,
	onOpenLedger,
	hasMore,
	loadingMore,
	onLoadMore,
}: {
	patrons: readonly T[];
	viewerUserId: string | null;
	/** The viewer's place when they're past the loaded pages. */
	offPageViewer?: { rank: number; count: number } | null;
	/** Said to a viewer with nothing counted yet. */
	zeroCountSentence: string;
	onOpenLedger: (patron: T) => void;
	hasMore: boolean;
	loadingMore: boolean;
	onLoadMore: () => void;
} & CommunityRankBoardCopy) {
	const copy = { countNoun, ledgerCta };
	const standing = resolveCommunityStanding(
		patrons,
		viewerUserId,
		offPageViewer,
	);
	// Everyone public is listed, but a panel takes something counted.
	const leaders = patrons
		.slice(0, LEADER_COUNT)
		.filter((patron) => patron.count > 0);
	const rest = patrons.slice(leaders.length);

	return (
		<div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pt-2">
			{leaders.length > 0 ? (
				<ol
					className={cn(
						"grid grid-cols-2 items-end gap-3",
						STAGE_CLASS[leaders.length],
					)}
				>
					{leaders.map((patron, place) => (
						<RankPanel
							key={patron.userId}
							patron={patron}
							place={place}
							copy={copy}
							isViewer={patron.userId === viewerUserId}
							isLastAlone={place === 1 && leaders.length === 2}
							onOpenLedger={() => onOpenLedger(patron)}
						/>
					))}
				</ol>
			) : null}
			{standing ? (
				<p className="text-balance text-center text-base text-foreground tabular-nums">
					{standing.count === 0
						? zeroCountSentence
						: standingSentence(standing, countNoun)}
				</p>
			) : null}
			{rest.length > 0 ? (
				<ol className="flex flex-col gap-2" start={leaders.length + 1}>
					{rest.map((patron) => (
						<RankRow
							key={patron.userId}
							patron={patron}
							copy={copy}
							isViewer={patron.userId === viewerUserId}
							onOpenLedger={() => onOpenLedger(patron)}
						/>
					))}
				</ol>
			) : null}
			{hasMore ? (
				<div className="flex justify-center pb-2">
					<Button
						type="button"
						variant="ghost-light"
						size="pill"
						disabled={loadingMore}
						onClick={onLoadMore}
						className="min-w-32"
					>
						{loadingMore ? "Loading…" : "Load more"}
					</Button>
				</div>
			) : null}
		</div>
	);
}
