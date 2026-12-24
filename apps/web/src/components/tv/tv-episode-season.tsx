"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import { useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	memo,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import {
	EPISODE_GLASS_BUTTON_CLASSNAME,
	EpisodePicture,
} from "@/components/tv/episode-picture";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { hasAired, railWindow, scoreBarHeight } from "@/lib/episode-guide";
import {
	compactHeroBits,
	formatHeroDate,
} from "@/lib/listing-detail-hero-facts";
import { fetchTvSeasonDetail } from "@/lib/still-api-fetch";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

export type GuideEpisode = {
	episode: number;
	name: string;
	/** Eden may hand dates over as `Date`; `formatHeroDate` reads both. */
	airDate: unknown;
	score: number | null;
	votes: number;
	runtime: number | null;
	stillPath: string | null;
};
export type GuideSeason = {
	season: number;
	average: number | null;
	episodes: GuideEpisode[];
};

/** Fewer scores than this and the graph says nothing. */
const GRAPH_FROM = 3;
const FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** What each episode is about. Extra to the cards, so a failure just leaves them shorter. */
function useSeasonOverviews(
	tvId: number,
	season: number,
): ReadonlyMap<number, string> {
	const [overviews, setOverviews] = useState<ReadonlyMap<number, string>>(
		() => new Map(),
	);
	useEffect(() => {
		const controller = new AbortController();
		fetchTvSeasonDetail(tvId, season, { signal: controller.signal })
			.then((res) => {
				const episodes = res.data?.season?.episodes ?? [];
				setOverviews(
					new Map(
						episodes.map((e) => [e.episode_number, e.overview?.trim() ?? ""]),
					),
				);
			})
			.catch((err: unknown) => {
				if (controller.signal.aborted) return;
				console.warn("[episodes] descriptions failed to load", err);
			});
		return () => controller.abort();
	}, [tvId, season]);
	return overviews;
}

function WatchedToggle({
	episode,
	isWatched,
	isBusy,
	onToggle,
}: {
	episode: GuideEpisode;
	isWatched: boolean;
	isBusy: boolean;
	onToggle: (episode: number, watched: boolean) => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={isWatched}
			aria-label={`Watched episode ${episode.episode}, ${episode.name}`}
			disabled={isBusy}
			onClick={() => onToggle(episode.episode, !isWatched)}
			className={EPISODE_GLASS_BUTTON_CLASSNAME}
		>
			<CheckGlyph12 aria-hidden className="size-3.5" />
		</button>
	);
}

const EpisodeCard = memo(function EpisodeCard({
	episode,
	overview,
	tag,
	isWatched,
	isPicked,
	toggle,
}: {
	episode: GuideEpisode;
	overview: string | undefined;
	tag: string | null;
	isWatched: boolean;
	isPicked: boolean;
	/** `null` until the episode has aired. */
	toggle: ReactNode;
}) {
	const meta = compactHeroBits([
		`Episode ${episode.episode}`,
		episode.runtime ? `${episode.runtime}\u00a0min` : null,
	]).join(" · ");
	const airDate = formatHeroDate(episode.airDate);
	return (
		<li className="episode-card">
			<EpisodePicture
				src={tmdbPosterUrlFromPath(episode.stillPath, "w780")}
				title={episode.name}
				titleAs="h3"
				meta={meta}
				isDimmed={isWatched}
				isPicked={isPicked}
				topLeft={
					tag ? <p className="font-medium text-sm leading-none">{tag}</p> : null
				}
				topRight={
					episode.score != null ? (
						<p className="font-semibold text-lg tabular-nums leading-none tracking-tight">
							<span className="sr-only">Score </span>
							{episode.score.toFixed(1)}
						</p>
					) : null
				}
			>
				{toggle}
			</EpisodePicture>
			<div className="px-1 pt-4">
				{/* Three lines are held from the start, so arriving text moves nothing. */}
				<p className="line-clamp-3 min-h-[3.75rem] text-pretty text-muted-foreground text-sm leading-5">
					{overview}
				</p>
				{airDate ? (
					<p className="mt-2 text-muted-foreground text-sm tabular-nums">
						{airDate}
					</p>
				) : null}
			</div>
		</li>
	);
});

function ScoreGraph({
	season,
	first,
	fits,
	current,
	onScrub,
}: {
	season: GuideSeason;
	first: number;
	fits: number;
	current: number;
	onScrub: (index: number) => void;
}) {
	const count = season.episodes.length;
	const episode = season.episodes[current];
	const valueText = episode
		? `Episode ${episode.episode}, ${episode.name}, ${
				episode.score == null ? "no score yet" : episode.score.toFixed(1)
			}`
		: undefined;
	return (
		<div
			className="episode-graph mx-auto w-full"
			style={
				{ "--count": count, maxWidth: `${count * 1.75}rem` } as CSSProperties
			}
		>
			<div
				aria-hidden
				className={cn(
					"flex h-full items-end",
					count > 60 ? "gap-px" : count > 26 ? "gap-0.5" : "gap-2",
				)}
			>
				{season.episodes.map((e, i) => (
					<span
						key={e.episode}
						className="episode-graph-bar"
						data-in-view={i >= first && i < first + fits ? "" : undefined}
						data-current={i === current ? "" : undefined}
						style={{ height: `${scoreBarHeight(e.score) * 100}%` }}
					/>
				))}
			</div>
			<input
				type="range"
				className="episode-graph-input"
				min={0}
				max={count - 1}
				step={1}
				value={current}
				aria-label={`Season ${season.season} episodes by score`}
				aria-valuetext={valueText}
				onChange={(event) => onScrub(Number(event.target.value))}
			/>
		</div>
	);
}

function StepButton({
	label,
	isDisabled,
	onClick,
	children,
}: {
	label: string;
	isDisabled: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<DetailMotionButton
			type="button"
			aria-label={label}
			// Stays focusable, so reaching the end doesn't drop keyboard focus.
			aria-disabled={isDisabled}
			onClick={() => {
				if (!isDisabled) onClick();
			}}
			className={cn(
				"flex size-11 items-center justify-center rounded-full bg-background text-foreground aria-disabled:cursor-default aria-disabled:text-muted-foreground aria-disabled:opacity-50",
				FOCUS_CLASS,
				DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
			)}
		>
			{children}
		</DetailMotionButton>
	);
}

/** One season: its scores as a graph you can drag, over a rail of its episodes. */
export function TvEpisodeSeason({
	tvId,
	season,
	startAt,
	bestEpisode,
	nextEpisode,
	watched,
	onToggleWatched,
	isBusy,
	leading,
}: {
	tvId: number;
	season: GuideSeason;
	/** Episode to open on. */
	startAt: number | null;
	bestEpisode: number | null;
	nextEpisode: number | null;
	/** "season:episode" keys. */
	watched: ReadonlySet<string>;
	onToggleWatched: (episode: number, watched: boolean) => void;
	isBusy: boolean;
	leading: ReactNode;
}) {
	const { episodes } = season;
	const railRef = useRef<HTMLUListElement>(null);
	const reduceMotion = useReducedMotion() ?? false;
	const overviews = useSeasonOverviews(tvId, season.season);
	const startIndex = Math.max(
		0,
		episodes.findIndex((e) => e.episode === startAt),
	);
	const [view, setView] = useState({ first: startIndex, fits: 1 });
	/** Asked for by name. The last few can't scroll to the front of the rail. */
	const [picked, setPicked] = useState<number | null>(
		startAt == null ? null : startIndex,
	);

	const measure = () => {
		const rail = railRef.current;
		if (!rail) return null;
		const [a, b] = rail.children as unknown as HTMLElement[];
		if (!a) return null;
		const gap = Number.parseFloat(getComputedStyle(rail).columnGap) || 0;
		const step = b ? b.offsetLeft - a.offsetLeft : a.offsetWidth + gap;
		return { rail, step, gap };
	};
	const syncView = () => {
		const size = measure();
		if (!size) return;
		const next = railWindow({
			scrollLeft: size.rail.scrollLeft,
			width: size.rail.clientWidth,
			step: size.step,
			gap: size.gap,
			count: episodes.length,
		});
		setView((prev) =>
			prev.first === next.first && prev.fits === next.fits ? prev : next,
		);
	};
	const goTo = (index: number, behavior: ScrollBehavior) => {
		const size = measure();
		size?.rail.scrollTo({ left: index * size.step, behavior });
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs once; a new season remounts this.
	useLayoutEffect(() => {
		if (startIndex > 0) goTo(startIndex, "instant");
		syncView();
		const rail = railRef.current;
		if (!rail) return;
		const observer = new ResizeObserver(syncView);
		observer.observe(rail);
		return () => observer.disconnect();
	}, []);

	const isPickedInView =
		picked != null && picked >= view.first && picked < view.first + view.fits;
	const current = isPickedInView ? picked : view.first;
	const atEnd = view.first + view.fits >= episodes.length;
	const page = (direction: 1 | -1) => {
		const last = Math.max(0, episodes.length - view.fits);
		const target = view.first + direction * view.fits;
		setPicked(null);
		goTo(
			Math.min(last, Math.max(0, target)),
			reduceMotion ? "instant" : "smooth",
		);
	};
	const hasGraph = episodes.filter((e) => e.score != null).length >= GRAPH_FROM;
	const now = Date.now();

	return (
		<div className="starting:opacity-0 transition-opacity duration-200 ease-out motion-reduce:transition-none">
			<div className="mb-6 grid grid-cols-[minmax(0,1fr)] items-end gap-x-4 gap-y-6 sm:grid-cols-[1fr_auto] lg:grid-cols-[minmax(max-content,1fr)_minmax(0,40rem)_minmax(max-content,1fr)]">
				<div className="min-h-14 min-w-0 sm:col-span-2 lg:order-2 lg:col-span-1">
					{hasGraph ? (
						<ScoreGraph
							season={season}
							first={view.first}
							fits={view.fits}
							current={current}
							onScrub={(index) => {
								setPicked(index);
								goTo(index, "instant");
							}}
						/>
					) : null}
				</div>
				<div className="justify-self-center sm:justify-self-start lg:order-1">
					{leading}
				</div>
				{/* Phones swipe the rail. */}
				<div className="hidden gap-2 justify-self-end sm:flex lg:order-3">
					<StepButton
						label="Earlier episodes"
						isDisabled={view.first === 0}
						onClick={() => page(-1)}
					>
						<ChevronLeftGlyph18 aria-hidden className="size-4" />
					</StepButton>
					<StepButton
						label="Later episodes"
						isDisabled={atEnd}
						onClick={() => page(1)}
					>
						<ChevronRightGlyph18 aria-hidden className="size-4" />
					</StepButton>
				</div>
			</div>
			<ul
				ref={railRef}
				aria-label={`Season ${season.season} episodes`}
				data-lenis-prevent-horizontal
				onScroll={syncView}
				className="episode-rail"
			>
				{episodes.map((episode, i) => {
					const isWatched = watched.has(`${season.season}:${episode.episode}`);
					const tag =
						episode.episode === nextEpisode
							? "Up next"
							: episode.episode === bestEpisode
								? "Highest rated"
								: null;
					return (
						<EpisodeCard
							key={episode.episode}
							episode={episode}
							overview={overviews.get(episode.episode)}
							tag={tag}
							isWatched={isWatched}
							isPicked={i === picked && isPickedInView}
							toggle={
								isWatched || hasAired(episode.airDate, now) ? (
									<WatchedToggle
										episode={episode}
										isWatched={isWatched}
										isBusy={isBusy}
										onToggle={onToggleWatched}
									/>
								) : null
							}
						/>
					);
				})}
			</ul>
		</div>
	);
}
