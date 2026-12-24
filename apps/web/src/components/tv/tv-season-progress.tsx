"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { cn } from "@still/ui/lib/utils";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { useTvDetailWatchContext } from "@/components/tv/tv-detail-watch-context";
import type { GuideSeason } from "@/components/tv/tv-episode-season";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { seasonProgress } from "@/lib/episode-guide";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { findLatestTvLogInScope } from "@/lib/tv-log-scope-prior";
import {
	presentTvSeasonScore,
	tvScoreSourceLabel,
} from "@/lib/tv-score-presentation";

const RING_BOX = 20;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_BOX - RING_STROKE) / 2;

/** How much of a season is watched: a ring that fills, then a check. */
export function SeasonRing({
	watched,
	total,
	className,
}: {
	watched: number;
	total: number;
	className?: string;
}) {
	const isDone = total > 0 && watched >= total;
	const share = total > 0 ? Math.min(1, watched / total) : 0;
	return (
		<span
			aria-hidden
			className={cn(
				"relative inline-flex shrink-0 items-center justify-center",
				className,
			)}
		>
			<svg
				viewBox={`0 0 ${RING_BOX} ${RING_BOX}`}
				className="absolute inset-0 size-full -rotate-90"
				fill="none"
				stroke="currentColor"
				strokeWidth={RING_STROKE}
				aria-hidden="true"
			>
				<circle
					cx={RING_BOX / 2}
					cy={RING_BOX / 2}
					r={RING_RADIUS}
					opacity={0.2}
				/>
				{share > 0 ? (
					<circle
						cx={RING_BOX / 2}
						cy={RING_BOX / 2}
						r={RING_RADIUS}
						pathLength={1}
						strokeDasharray={`${share} 1`}
						className="transition-[stroke-dasharray] duration-300 ease-out motion-reduce:transition-none"
					/>
				) : null}
			</svg>
			{isDone ? <CheckGlyph12 className="size-[45%]" /> : null}
		</span>
	);
}

const PILL_CLASS =
	"inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-5 font-semibold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-default disabled:opacity-50";
const MAIN_PILL_CLASS = cn(PILL_CLASS, "bg-foreground text-background");
const QUIET_PILL_CLASS = cn(
	PILL_CLASS,
	"bg-background text-foreground",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

/** Where you are in the season on screen, your score for it, and logging all of it at once. */
export function TvSeasonProgress({ season }: { season: GuideSeason }) {
	const { tvWatch, userState } = useTvDetailWatchContext();
	const { myLogs, handleEditLog, handleOpenQuickLog } = userState;
	const number = season.season;
	const { watched, total, unaired } = seasonProgress(
		season,
		tvWatch.watchedKeySet,
		Date.now(),
	);
	const isDone = total > 0 && watched >= total;
	const scope = { logScope: "season" as const, seasonNumber: number };
	const log = findLatestTvLogInScope(myLogs, scope);
	const score = presentTvSeasonScore(myLogs, number);
	const scoreText =
		score.rating == null ? null : formatStoredLogRatingDisplay(score.rating);
	const scoreSource = tvScoreSourceLabel("season", score);
	const isMarking = tvWatch.busy === "season";

	return (
		<div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
			<div className="flex items-center gap-3.5 text-foreground">
				<SeasonRing watched={watched} total={total} className="size-11" />
				<div>
					<p className="font-semibold text-lg tabular-nums leading-tight tracking-tight">
						{isDone
							? `All ${total} episodes watched`
							: `${watched} of ${total} episodes watched`}
					</p>
					<p className="mt-1 text-muted-foreground text-sm tabular-nums leading-tight">
						{scoreText && scoreSource ? (
							<>
								<span className="font-semibold text-foreground">
									{scoreText}
								</span>{" "}
								{scoreSource}
							</>
						) : unaired > 0 ? (
							`${unaired} still to air`
						) : (
							`Season ${number}`
						)}
					</p>
				</div>
			</div>
			<div className="flex gap-2">
				{isDone ? (
					<>
						{log ? (
							<DetailMotionButton
								type="button"
								className={QUIET_PILL_CLASS}
								onClick={() => handleOpenQuickLog(scope, { asRewatch: true })}
							>
								Log again
							</DetailMotionButton>
						) : null}
						<DetailMotionButton
							type="button"
							className={
								log?.rating == null ? MAIN_PILL_CLASS : QUIET_PILL_CLASS
							}
							onClick={() =>
								log ? handleEditLog(log) : handleOpenQuickLog(scope)
							}
						>
							{log == null
								? "Log season"
								: log.rating == null
									? "Rate season"
									: "Edit log"}
						</DetailMotionButton>
					</>
				) : unaired === 0 ? (
					// A season still airing can't be finished yet; its episodes can be checked off.
					<DetailMotionButton
						type="button"
						className={cn(MAIN_PILL_CLASS, "min-w-[12rem]")}
						disabled={!tvWatch.hydrated || tvWatch.busy != null}
						onClick={() => void tvWatch.markSeasonComplete(number)}
					>
						{isMarking ? "Marking…" : "Mark season watched"}
					</DetailMotionButton>
				) : null}
			</div>
		</div>
	);
}
