"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { useTvDetailWatchContext } from "@/components/tv/tv-detail-watch-context";
import {
	type GuideSeason,
	TvEpisodeSeason,
} from "@/components/tv/tv-episode-season";
import {
	SeasonRing,
	TvSeasonProgress,
} from "@/components/tv/tv-season-progress";
import { api } from "@/lib/api";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import {
	formatWatchTime,
	type GuideCell,
	hasAired,
	seasonProgress,
} from "@/lib/episode-guide";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { announceMovieDetailSectionsChanged } from "@/lib/movie-detail-sections";
import { TV_DETAIL_SECTION } from "@/lib/tv-detail-sections";
import { presentTvTitleScore } from "@/lib/tv-score-presentation";
import "./episode-guide.css";

type EpisodeRatings = {
	seasons: GuideSeason[];
	best: GuideCell | null;
	totalMinutes: number;
};
type LoadState =
	| { status: "loading" }
	| { status: "failed" }
	| { status: "ready"; data: EpisodeRatings };

/** Start loading a screen early, so scrolling at a normal pace never catches it. */
const PRELOAD_MARGIN = "800px";
const FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";
const SMALL_BUTTON_CLASS = cn(
	"inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-background px-4.5 font-medium text-foreground text-sm tabular-nums",
	FOCUS_CLASS,
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

function useEpisodeRatings(tvId: number) {
	const [state, setState] = useState<LoadState>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);
	const [isNear, setIsNear] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const target = ref.current;
		if (!target || isNear) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry?.isIntersecting) setIsNear(true);
			},
			{ rootMargin: PRELOAD_MARGIN },
		);
		observer.observe(target);
		return () => observer.disconnect();
	}, [isNear]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the retry button.
	useEffect(() => {
		if (!isNear) return;
		let isCancelled = false;
		setState({ status: "loading" });
		api.api
			.tv({ id: String(tvId) })
			["episode-ratings"].get()
			.then((res) => {
				if (isCancelled) return;
				setState(
					res.error || !res.data
						? { status: "failed" }
						: { status: "ready", data: res.data as EpisodeRatings },
				);
			})
			.catch(() => {
				if (!isCancelled) setState({ status: "failed" });
			});
		return () => {
			isCancelled = true;
		};
	}, [isNear, tvId, attempt]);

	return { state, ref, retry: () => setAttempt((n) => n + 1) };
}

/** The line under the title: the whole show, or how far through it you are. */
function useShowSummary(data: EpisodeRatings | null): string {
	const { tvWatch, userState } = useTvDetailWatchContext();
	// Holds the line's height while loading.
	if (!data) return "\u00a0";
	const now = Date.now();
	let watched = 0;
	let aired = 0;
	for (const season of data.seasons) {
		watched += seasonProgress(season, tvWatch.watchedKeySet, now).watched;
		aired += season.episodes.filter((e) => hasAired(e.airDate, now)).length;
	}
	const rating = presentTvTitleScore(userState.myLogs).rating;
	const score = rating == null ? null : formatStoredLogRatingDisplay(rating);
	const scoreText = score ? `Your show score is ${score}` : null;
	if (watched === 0) {
		const time = formatWatchTime(data.totalMinutes);
		return (
			[time ? `${time} to watch everything so far` : null, scoreText]
				.filter(Boolean)
				.join(" · ") || "\u00a0"
		);
	}
	const left = Math.max(0, aired - watched);
	const timeLeft = left
		? formatWatchTime(Math.round((data.totalMinutes * left) / aired))
		: null;
	return [
		left
			? `${watched} of ${aired} watched in all`
			: "You've seen every episode so far",
		timeLeft ? `${timeLeft} to go` : null,
		scoreText,
	]
		.filter(Boolean)
		.join(" · ");
}

type Target = GuideCell & { id: number };

function Guide({ tvId, data }: { tvId: number; data: EpisodeRatings }) {
	const { tvWatch } = useTvDetailWatchContext();
	const { isActivelyTracking, nextEpisode } = tvWatch;
	const upNext =
		isActivelyTracking && nextEpisode
			? {
					season: nextEpisode.seasonNumber,
					episode: nextEpisode.episodeNumber,
				}
			: null;
	// Where you are when the section opens. Marking one watched must not move the rail.
	const [startedAt] = useState(upNext);
	const [target, setTarget] = useState<Target | null>(null);
	const place = target ?? startedAt;
	const season =
		data.seasons.find((s) => s.season === place?.season) ?? data.seasons[0];
	const best = data.best;
	const bestScore = data.seasons
		.find((s) => s.season === best?.season)
		?.episodes.find((e) => e.episode === best?.episode)?.score;
	if (!season) return null;
	const now = Date.now();

	const show = (cell: GuideCell) =>
		setTarget((prev) => ({ ...cell, id: (prev?.id ?? 0) + 1 }));

	return (
		<div className="flex flex-col gap-8">
			{data.seasons.length > 1 ? (
				<div className="episode-seasons -my-1" data-lenis-prevent-horizontal>
					<ul className="mx-auto flex w-max gap-2 p-1">
						{data.seasons.map((s) => {
							const isShown = s.season === season.season;
							const progress = seasonProgress(s, tvWatch.watchedKeySet, now);
							return (
								<li key={s.season}>
									<button
										type="button"
										aria-pressed={isShown}
										onClick={() => show({ season: s.season, episode: 0 })}
										className={cn(
											"flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 font-medium text-sm tabular-nums transition-colors duration-150 ease-out",
											isShown
												? "bg-foreground text-background"
												: "bg-background text-foreground",
											!isShown && DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
											FOCUS_CLASS,
										)}
									>
										{progress.watched > 0 ? (
											<>
												<SeasonRing
													watched={progress.watched}
													total={progress.total}
													className="-ml-1 size-5"
												/>
												<span className="sr-only">
													{progress.watched} of {progress.total} watched,
												</span>
											</>
										) : null}
										Season {s.season}
										{s.average != null ? (
											<span className="opacity-70">
												<span className="sr-only">average score </span>
												{s.average.toFixed(1)}
											</span>
										) : null}
									</button>
								</li>
							);
						})}
					</ul>
				</div>
			) : null}
			<TvSeasonProgress season={season} />
			<TvEpisodeSeason
				key={`${season.season}-${target?.id ?? 0}`}
				tvId={tvId}
				season={season}
				startAt={place?.season === season.season ? place.episode || null : null}
				bestEpisode={best?.season === season.season ? best.episode : null}
				nextEpisode={upNext?.season === season.season ? upNext.episode : null}
				watched={tvWatch.watchedKeySet}
				isBusy={!tvWatch.hydrated || tvWatch.busy != null}
				onToggleWatched={(episode, watched) =>
					void tvWatch.toggleEpisodeWatched(season.season, episode, watched)
				}
				leading={
					best && bestScore != null ? (
						<DetailMotionButton
							type="button"
							onClick={() => show(best)}
							className={SMALL_BUTTON_CLASS}
						>
							Highest rated
							<span className="ml-2 text-muted-foreground">
								S{best.season} E{best.episode}
							</span>
						</DetailMotionButton>
					) : null
				}
			/>
		</div>
	);
}

/** Every season's episodes and scores, how far you are, and logging what you watched. */
export function TvEpisodeGuide({
	tvId,
	numberOfSeasons,
}: {
	tvId: number;
	numberOfSeasons: number;
}) {
	const { state, ref, retry } = useEpisodeRatings(tvId);
	const { hydrated } = useTvDetailWatchContext().tvWatch;
	const summary = useShowSummary(state.status === "ready" ? state.data : null);
	const isEmpty = state.status === "ready" && state.data.seasons.length === 0;
	// biome-ignore lint/correctness/useExhaustiveDependencies: tell the legend when the section goes.
	useEffect(() => {
		announceMovieDetailSectionsChanged();
	}, [isEmpty]);
	if (isEmpty) return null;

	return (
		<MovieDetailBodySection
			id={TV_DETAIL_SECTION.episodes}
			title="Episodes"
			subtitle={summary}
		>
			<div ref={ref}>
				{state.status === "ready" && hydrated ? (
					<Guide key={tvId} tvId={tvId} data={state.data} />
				) : null}
				{/* Waits for your progress too, so it can open on your next episode. */}
				{state.status === "loading" ||
				(state.status === "ready" && !hydrated) ? (
					<div
						role="status"
						aria-label="Loading episodes"
						className="flex flex-col gap-8"
					>
						{numberOfSeasons > 1 ? (
							<div className="mx-auto h-11 w-72 max-w-full rounded-full bg-background" />
						) : null}
						<div className="mx-auto h-26 w-72 max-w-full rounded-2xl bg-background/50 sm:h-12 sm:w-full" />
						<div>
							<div className="mx-auto mb-6 h-31 max-w-xl rounded-2xl bg-background/50 lg:h-14" />
							<div className="episode-rail">
								{[1, 2, 3, 4].map((n) => (
									<div key={n} className="episode-card">
										<div className="aspect-3/2 rounded-[1.5rem] bg-background" />
										<div className="h-26" />
									</div>
								))}
							</div>
						</div>
					</div>
				) : null}
				{state.status === "failed" ? (
					<div className="flex flex-col items-center gap-4 text-muted-foreground text-sm">
						<p>Couldn't load the episodes. Try again.</p>
						<button
							type="button"
							onClick={retry}
							className={SMALL_BUTTON_CLASS}
						>
							Try again
						</button>
					</div>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
