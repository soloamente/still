"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { ClapperboardGlyph18 } from "@still/ui/icons/nucleo-ui/ClapperboardGlyph18";
import { EyeGlyph18 } from "@still/ui/icons/nucleo-ui/EyeGlyph18";
import { ThumbsDownGlyph18 } from "@still/ui/icons/nucleo-ui/ThumbsDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
	useCallback,
	useEffect,
	useId,
	useReducer,
	useRef,
	useState,
} from "react";
import { useHomeBrowseSurfaceOptional } from "@/components/home/home-browse-surface-context";
import { HomeTasteMatchedHeroSkeleton } from "@/components/home/home-taste-matched-hero-skeleton";
import {
	SuggestionActions,
	type SuggestionStep,
} from "@/components/home/suggestion-actions";
import { SuggestionCards } from "@/components/home/suggestion-cards";
import { SuggestionReasonEyebrow } from "@/components/home/suggestion-eyebrow";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { useCatalogSearchDialog } from "@/lib/catalog-search-dialog-store";
import { formatDayKey, pickDailySpotlight } from "@/lib/daily-pick";
import { heroCardIds, neighbourAfterRemoval } from "@/lib/hero-card-order";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import { clampLogRatingDisplay } from "@/lib/log-rating";
import { formatTodayYmd } from "@/lib/log-watched-date";
import { announceSavedFlight } from "@/lib/saved-flight";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";
import {
	deleteLog,
	fetchMyLogsForMovie,
	fetchMyLogsForTv,
	postLog,
	postWatchlistAdd,
} from "@/lib/still-api-fetch";
import {
	fetchListingTitleLogoPath,
	fetchListingTrailer,
} from "@/lib/suggestion-extras";
import { suggestionItemFromFilm } from "@/lib/suggestion-item";
import { filmReasonTitles } from "@/lib/suggestion-reason";
import {
	activeIndexAfterRemoval,
	buildTasteQueueBackfillRunner,
	createTasteQueueBackfillScheduler,
	railAfterTasteRefresh,
	sameTasteRailIds,
} from "@/lib/taste-match-queue";
import {
	reconcileTasteMatchMovies,
	TASTE_MATCH_MIN_RESULTS,
	type TasteMatchedDiscoveryPayload,
	type TasteMatchMovie,
	tasteMatchedRailTitle,
} from "@/lib/taste-matched-discovery";
import {
	dispatchTasteTitleConsumed,
	TASTE_TITLE_CONSUMED_EVENT,
	type TasteTitleConsumedDetail,
} from "@/lib/taste-title-consumed-events";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import {
	TODAY_CARD_ACTION_CLASSNAME,
	TODAY_CARD_HEADING_CLASSNAME,
	TODAY_SUPPORTING_CARD_CLASSNAME,
} from "@/lib/today-card-layout";
import { buildTodayInstantLogPayload } from "@/lib/today-instant-log";
import {
	readTodayPickContinuity,
	skipTodayPickContinuity,
	writeTodayPickContinuity,
} from "@/lib/today-pick-continuity";
import { todayPickCookie } from "@/lib/today-pick-cookie";
import {
	INITIAL_TODAY_PICK_STATE,
	reduceTodayPick,
	todayPickCompletedTmdbId,
	todayPickStatusCopy,
} from "@/lib/today-pick-state";
import { dispatchTodayWeekRefresh } from "@/lib/today-week-pulse";
import { useHeroCardOrder } from "@/lib/use-hero-card-order";
import { useTrackImpressionOnce } from "@/lib/use-track-impression-once";

function moviesFromTastePayload(
	data: TasteMatchedDiscoveryPayload,
): TasteMatchMovie[] {
	if (data.coldStart) return [];
	return reconcileTasteMatchMovies(data.movies, data.consumedTmdbIds);
}

function tasteHeroIsEmpty(movies: TasteMatchMovie[]): boolean {
	return movies.length < TASTE_MATCH_MIN_RESULTS;
}

/** Stored skips plus taps that landed before a pin or a real session id. */
function mergeTodayPickSkippedIds(
	stored: number[],
	pending: number[],
): number[] {
	const seen = new Set(stored);
	const merged = [...stored];
	for (const id of pending) {
		if (!seen.has(id)) {
			seen.add(id);
			merged.push(id);
		}
	}
	return merged;
}

type TodayPickAction =
	| "watched"
	| "watchlist"
	| "not_interested"
	| "pick_another"
	| "undo"
	| "open_detail";

/** Today pick funnel — fired once per completed action (after the server confirms). */
function trackTodayPickAction(
	action: TodayPickAction,
	tmdbId: number | null,
	extra: Record<string, unknown> = {},
	media: "movie" | "tv" = "movie",
): void {
	trackSenseProductEvent("today.pick.action", {
		action,
		tmdbId,
		// Movie payloads stay as they are. TV picks carry `media: "tv"`.
		...(media === "tv" ? { media: "tv" as const } : {}),
		...extra,
	});
}

type TodayHeroMedia = "movie" | "tv";

/**
 * `legacy-autoswap` — consumed titles leave the queue immediately (standalone hero).
 * `today-shell` — Today's Pick stays on `just_logged` until the rating step
 * settles; `complete` (rating settled, watchlisted, or consumed elsewhere)
 * skips that title and advances the day-seeded hero once.
 */
export type HomeTasteHeroCompletionMode = "legacy-autoswap" | "today-shell";

/** Honest pick empty / error tile — Today keeps rendering week + circle beside it. */
function TodayPickEmptyTile({
	failed,
	media,
	onRetry,
}: {
	failed: boolean;
	media: "movie" | "tv";
	onRetry: () => void;
}) {
	const headingId = useId();
	const requestSearch = useCatalogSearchDialog((s) => s.requestOpen);
	const noun = media === "tv" ? "shows" : "films";
	return (
		<section
			aria-labelledby={headingId}
			className={cn(
				TODAY_SUPPORTING_CARD_CLASSNAME,
				"min-h-0 rounded-[2rem] bg-card",
			)}
		>
			<h3 id={headingId} className={TODAY_CARD_HEADING_CLASSNAME}>
				Today’s pick
			</h3>
			{failed ? (
				<>
					<p className="text-muted-foreground text-sm">
						Couldn’t load today’s pick.
					</p>
					<button
						type="button"
						className={TODAY_CARD_ACTION_CLASSNAME}
						onClick={onRetry}
					>
						Try again
					</button>
				</>
			) : (
				<>
					<p className="max-w-prose text-balance font-semibold text-foreground text-lg leading-snug tracking-tight">
						Log a few more {noun} and a pick matched to your taste will be
						waiting here.
					</p>
					<button
						type="button"
						className={TODAY_CARD_ACTION_CLASSNAME}
						onClick={() => requestSearch()}
					>
						Log a title
					</button>
				</>
			)}
		</section>
	);
}

export function HomeTasteMatchedHero({
	initial,
	completionMode = "legacy-autoswap",
	media = "movie",
	viewerUserId = "",
	initialPickId = null,
}: {
	initial?: TasteMatchedDiscoveryPayload | null;
	completionMode?: HomeTasteHeroCompletionMode;
	/** Movie keeps film routes and instant Watched. TV is show-scoped. */
	media?: TodayHeroMedia;
	/** Known on the server, so the daily pick is right before the session loads. */
	viewerUserId?: string;
	/** Today's pick worked out on the server, centred in the first paint. */
	initialPickId?: number | null;
}) {
	const router = useRouter();
	// Films and series stay mounted side by side; only the open one may play.
	const activeBrowse = useHomeBrowseSurfaceOptional()?.activeBrowse;
	const isOpenSide =
		activeBrowse == null || activeBrowse === (media === "tv" ? "tv" : "movies");
	const isTodayShell = completionMode === "today-shell";
	/** Stable read for callbacks shared with the standalone hero (no dep churn). */
	const isTodayShellRef = useRef(isTodayShell);
	isTodayShellRef.current = isTodayShell;
	const sessionUserId = authClient.useSession().data?.user.id ?? viewerUserId;
	/** Skips made before a pin exists or session hydrates — first persist must merge these. */
	const pendingSkipsRef = useRef<number[]>([]);
	const openQuickLog = useQuickLog((s) => s.open);
	const [pickState, dispatchPick] = useReducer(
		reduceTodayPick,
		INITIAL_TODAY_PICK_STATE,
	);
	const pickStateRef = useRef(pickState);
	/** Once the queue met the quality bar, a short backfill gap must not flash the empty tile. */
	const queueQualifiedRef = useRef(false);
	/** Auto-advance on `complete` once per title — the effect must not loop. */
	const advancedCompleteTmdbIdRef = useRef<number | null>(null);
	const [payload, setPayload] = useState<TasteMatchedDiscoveryPayload | null>(
		initial ?? null,
	);
	const [movies, setMovies] = useState<TasteMatchMovie[]>(() =>
		initial && !initial.coldStart ? moviesFromTastePayload(initial) : [],
	);
	const [genrePhrase, setGenrePhrase] = useState<string | null>(
		initial && !initial.coldStart ? (initial.genrePhrase ?? null) : null,
	);
	const [loading, setLoading] = useState(initial === undefined);
	const [activeIndex, setActiveIndex] = useState(() =>
		Math.max(
			0,
			movies.findIndex((film) => film.tmdbId === initialPickId),
		),
	);
	/** The day's pick. Browsing the row does not change it. */
	const [todayPickId, setTodayPickId] = useState<number | null>(initialPickId);
	/** The patron has scrolled the row, so refreshes must not pull them back. */
	const [patronMoved, setPatronMoved] = useState(false);
	const patronMovedRef = useRef(patronMoved);
	patronMovedRef.current = patronMoved;
	const [watchlistBusy, setWatchlistBusy] = useState(false);
	const [instantLogBusy, setInstantLogBusy] = useState(false);
	const [undoBusy, setUndoBusy] = useState(false);
	const moreButtonRef = useRef<HTMLButtonElement>(null);
	const focusMoreAfterUndoRef = useRef(false);
	const [priorLogCount, setPriorLogCount] = useState(0);
	const moviesRef = useRef(movies);
	const activeIndexRef = useRef(activeIndex);
	const backfillSchedulerRef = useRef<ReturnType<
		typeof createTasteQueueBackfillScheduler
	> | null>(null);

	/** Day-seeded spotlight among the current for-you queue (Today shell only). */
	function resolveTodayHeroIndex(films: { tmdbId: number }[]): number {
		const dayKey = formatDayKey(readViewerTimeZone());
		const pin = readTodayPickContinuity({ media, dayKey });
		const heroId = pickDailySpotlight({
			rankedIds: films.map((film) => film.tmdbId),
			dayKey,
			userId: sessionUserId,
			surface: media,
			skippedIds: mergeTodayPickSkippedIds(
				pin?.skippedIds ?? [],
				pendingSkipsRef.current,
			),
			// A new tab has no pin of its own yet: keep the card the server painted.
			pinnedId: pin ? pin.tmdbId : initialPickId,
		});
		if (heroId == null) return 0;
		const index = films.findIndex((film) => film.tmdbId === heroId);
		return index >= 0 ? index : 0;
	}

	/** Persist only with a real session so an empty id cannot lock today's pin. */
	function persistTodayPickContinuity(
		input: Parameters<typeof writeTodayPickContinuity>[0],
	): void {
		if (sessionUserId === "") return;
		const skippedIds = mergeTodayPickSkippedIds(
			input.skippedIds ?? [],
			pendingSkipsRef.current,
		);
		writeTodayPickContinuity({ ...input, skippedIds });
		const written = readTodayPickContinuity({
			media: input.media ?? media,
			dayKey: input.dayKey,
		});
		if (written) {
			pendingSkipsRef.current = pendingSkipsRef.current.filter(
				(id) => !written.skippedIds.includes(id),
			);
		}
	}

	/** skipTodayPickContinuity no-ops without a pin — hold that skip for the first write. */
	function rememberTodayPickSkip(tmdbId: number, dayKey: string): void {
		const pin = readTodayPickContinuity({ media, dayKey });
		// Empty session must not write a skip; the ref holds it until a real session pins.
		if (sessionUserId !== "") {
			skipTodayPickContinuity(tmdbId, { media, dayKey });
		}
		if (
			(sessionUserId === "" || pin == null) &&
			!pendingSkipsRef.current.includes(tmdbId)
		) {
			pendingSkipsRef.current = [...pendingSkipsRef.current, tmdbId];
		}
	}

	/** Resolve the Today index and persist a new pin without dropping the day's skips. */
	function commitTodayHeroIndex(
		films: TasteMatchMovie[],
		reason: string,
	): number {
		const dayKey = formatDayKey(readViewerTimeZone());
		const pin = readTodayPickContinuity({ media, dayKey });
		const index = resolveTodayHeroIndex(films);
		const film = films[index];
		// An empty session id is pre-hydration — writing then would lock a guest pin.
		if (
			sessionUserId !== "" &&
			film != null &&
			(film.tmdbId !== pin?.tmdbId || pendingSkipsRef.current.length > 0)
		) {
			persistTodayPickContinuity({
				film,
				reason,
				media,
				dayKey,
				skippedIds: pin?.skippedIds ?? [],
			});
		}
		setTodayPickId(film?.tmdbId ?? null);
		return index;
	}

	/** A background refresh keeps the card the patron scrolled to, if it is still here. */
	function indexAfterRefresh(films: TasteMatchMovie[], pick: number): number {
		if (!patronMovedRef.current) return pick;
		const kept = films.findIndex(
			(film) => film.tmdbId === spotlightTmdbIdRef.current,
		);
		return kept >= 0 ? kept : pick;
	}

	/**
	 * Where to go once `tmdbId` has left. Finishing today's pick brings in the
	 * next one; finishing any other card moves on to the card beside it.
	 */
	function indexAfterLeaving(
		tmdbId: number,
		remaining: TasteMatchMovie[],
	): number {
		const wasTodayPick = todayPickIdRef.current === tmdbId;
		const pick = commitTodayHeroIndex(
			remaining,
			tasteMatchedRailTitle(genrePhrase),
		);
		if (wasTodayPick) return pick;
		const beside = neighbourAfterRemoval(cardOrderRef.current, tmdbId);
		const index = remaining.findIndex((film) => film.tmdbId === beside);
		return index >= 0 ? index : pick;
	}

	useEffect(() => {
		moviesRef.current = movies;
		if (movies.length >= TASTE_MATCH_MIN_RESULTS) {
			queueQualifiedRef.current = true;
		}
	}, [movies]);

	useEffect(() => {
		activeIndexRef.current = activeIndex;
	}, [activeIndex]);

	useEffect(() => {
		pickStateRef.current = pickState;
	}, [pickState]);

	const fetchTasteForYou = useCallback(async () => {
		try {
			// Movie for-you stays parameter-free. TV retries the show catalogue.
			const res =
				media === "tv"
					? await api.api.taste["for-you"].get({ query: { media: "tv" } })
					: await api.api.taste["for-you"].get();
			if (res.error || !res.data) return null;
			return res.data as TasteMatchedDiscoveryPayload;
		} catch {
			return null;
		}
	}, [media]);

	/** Today empty-tile **Try again** — refetch for-you after a failed load. */
	const handleRetryPick = useCallback(async () => {
		setLoading(true);
		const data = await fetchTasteForYou();
		const films = data ? moviesFromTastePayload(data) : [];
		const nextGenrePhrase =
			data && !data.coldStart ? (data.genrePhrase ?? null) : null;
		setPayload(data);
		setMovies(films);
		setGenrePhrase(nextGenrePhrase);
		setActiveIndex(
			isTodayShell
				? commitTodayHeroIndex(films, tasteMatchedRailTitle(nextGenrePhrase))
				: 0,
		);
		setLoading(false);
	}, [fetchTasteForYou, isTodayShell, media, sessionUserId]);

	/**
	 * Replace the poster rail from a fresh for-you response. Today's pin stays
	 * unless that title was the one just logged. A cached home payload otherwise
	 * keeps yesterday's posters after a diary save.
	 */
	const refreshRailFromDiary = useCallback(
		async (consumedTmdbId: number | null) => {
			const heldId =
				pickStateRef.current.phase === "just_logged"
					? pickStateRef.current.tmdbId
					: null;
			if (heldId != null && heldId === consumedTmdbId) return;
			const requestedMedia = media;
			const data = await fetchTasteForYou();
			if (!data || mediaLiveRef.current !== requestedMedia) return;
			if (
				pickStateRef.current.phase === "just_logged" &&
				pickStateRef.current.tmdbId === consumedTmdbId
			) {
				return;
			}
			const fresh = data.coldStart ? [] : moviesFromTastePayload(data);
			const dayKey = formatDayKey(readViewerTimeZone());
			const pin = isTodayShell
				? readTodayPickContinuity({ media, dayKey })
				: null;
			const pinnedId = pin?.tmdbId ?? heldId;
			const pinned =
				pinnedId != null && pinnedId !== consumedTmdbId
					? (fresh.find((film) => film.tmdbId === pinnedId) ??
						moviesRef.current.find((film) => film.tmdbId === pinnedId) ??
						(pin?.tmdbId === pinnedId ? pin.film : null))
					: null;
			const next = railAfterTasteRefresh({
				fresh,
				pinned,
				consumedTmdbId,
			});
			const nextGenrePhrase = data.coldStart
				? null
				: (data.genrePhrase ?? null);
			if (consumedTmdbId == null && sameTasteRailIds(moviesRef.current, next)) {
				return;
			}
			setPayload(data);
			setGenrePhrase(nextGenrePhrase);
			setMovies(next);
			if (heldId != null) {
				const heldIndex = next.findIndex((film) => film.tmdbId === heldId);
				if (heldIndex >= 0) setActiveIndex(heldIndex);
			} else if (isTodayShell) {
				setActiveIndex(
					indexAfterRefresh(
						next,
						commitTodayHeroIndex(next, tasteMatchedRailTitle(nextGenrePhrase)),
					),
				);
			}
		},
		[fetchTasteForYou, isTodayShell, media, sessionUserId],
	);

	useEffect(() => {
		const scheduler = createTasteQueueBackfillScheduler({
			runBackfill: buildTasteQueueBackfillRunner({
				getMovies: () => moviesRef.current,
				setMovies,
				fetchForYou: fetchTasteForYou,
			}),
		});
		backfillSchedulerRef.current = scheduler;
		return () => {
			scheduler.cancel();
			backfillSchedulerRef.current = null;
		};
	}, [fetchTasteForYou]);

	const safeActiveIndex = Math.min(activeIndex, Math.max(movies.length - 1, 0));
	const spotlight = movies[safeActiveIndex] ?? null;
	/**
	 * Enrichment effects below key off this id, never the `spotlight` object:
	 * they write the fetched logo/trailer back into `movies`, which rebuilds that
	 * object and would otherwise retrigger them in an endless fetch loop.
	 */
	const spotlightTmdbId = spotlight?.tmdbId ?? null;
	const spotlightTmdbIdRef = useRef(spotlightTmdbId);
	useEffect(() => {
		if (!isTodayShell || todayPickId == null) return;
		const dayKey = formatDayKey(readViewerTimeZone());
		// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing in Safari and Firefox.
		document.cookie = todayPickCookie(media, dayKey, todayPickId);
	}, [isTodayShell, media, todayPickId]);

	const todayPickIdRef = useRef(todayPickId);
	todayPickIdRef.current = todayPickId;
	const cardOrder = useHeroCardOrder({
		ids: heroCardIds(
			movies.map((film) => film.tmdbId),
			spotlightTmdbId,
		),
		activeId: spotlightTmdbId,
		patronMoved,
	});
	const cardOrderRef = useRef(cardOrder);
	cardOrderRef.current = cardOrder;

	useEffect(() => {
		spotlightTmdbIdRef.current = spotlightTmdbId;
	}, [spotlightTmdbId]);

	const mediaBoundRef = useRef(media);
	/** Latest catalogue — an in-flight for-you refresh must not land on the other tab. */
	const mediaLiveRef = useRef(media);
	mediaLiveRef.current = media;
	useEffect(() => {
		if (initial === undefined) return;
		const fresh =
			initial && !initial.coldStart ? moviesFromTastePayload(initial) : [];
		// Same component instance serves both catalogues. A finished film pick
		// must not stay logged, or pin that film, when this hero becomes a show.
		const mediaChanged = mediaBoundRef.current !== media;
		if (mediaChanged) {
			mediaBoundRef.current = media;
			dispatchPick({ type: "pick_another" });
			setPatronMoved(false);
		}
		// A server refresh drops consumed titles — keep a completed Today pick
		// in the rail so the complete-phase advance can skip it once.
		const completedId = mediaChanged
			? null
			: todayPickCompletedTmdbId(pickStateRef.current);
		const completedFilm =
			completedId == null
				? undefined
				: moviesRef.current.find((film) => film.tmdbId === completedId);
		// Home remounts after a title-page visit: a pick finished there comes back
		// as done (snapshot, since the server already dropped it) — then the
		// complete-phase effect skips it and advances the day's next hero.
		const dayKey = formatDayKey(readViewerTimeZone());
		const continuity =
			isTodayShell && completedId == null
				? readTodayPickContinuity({ media, dayKey })
				: null;
		// A Watched pin waiting on How was it? is not complete — restore the rating step.
		const pendingLogId =
			continuity && continuity.completedVia == null && continuity.pendingLogId
				? continuity.pendingLogId
				: null;
		const pendingFilm =
			continuity && pendingLogId
				? (fresh.find((film) => film.tmdbId === continuity.tmdbId) ??
					continuity.film)
				: undefined;
		const restoredVia = continuity?.completedVia ?? null;
		const restoredFilm =
			continuity && restoredVia && pendingLogId == null
				? (fresh.find((film) => film.tmdbId === continuity.tmdbId) ??
					continuity.film)
				: undefined;
		const pinnedFilm = completedFilm ?? pendingFilm ?? restoredFilm;
		const nextFilms = pinnedFilm
			? [
					pinnedFilm,
					...fresh.filter((film) => film.tmdbId !== pinnedFilm.tmdbId),
				]
			: fresh;
		const nextGenrePhrase =
			initial && !initial.coldStart ? (initial.genrePhrase ?? null) : null;
		setPayload(initial);
		setMovies(nextFilms);
		if (pendingFilm && pendingLogId) {
			dispatchPick({
				type: "logged",
				tmdbId: pendingFilm.tmdbId,
				logId: pendingLogId,
			});
		} else if (restoredFilm && restoredVia) {
			dispatchPick({
				type: "restored_complete",
				tmdbId: restoredFilm.tmdbId,
				via: restoredVia,
			});
		}
		setGenrePhrase(nextGenrePhrase);
		setLoading(false);
		setActiveIndex(
			isTodayShell
				? indexAfterRefresh(
						nextFilms,
						commitTodayHeroIndex(
							nextFilms,
							tasteMatchedRailTitle(nextGenrePhrase),
						),
					)
				: 0,
		);
		// RSC can be the page from before this log. Pull a fresh rail once the
		// session id is real; the day's pin is reapplied inside the refresh.
		// A rating step or a finished pick restores itself — don't race that.
		if (sessionUserId !== "" && pendingFilm == null && restoredFilm == null) {
			void refreshRailFromDiary(null);
		}
	}, [initial, isTodayShell, media, refreshRailFromDiary, sessionUserId]);

	useEffect(() => {
		if (initial !== undefined) return;
		let cancelled = false;
		async function load() {
			try {
				const res =
					media === "tv"
						? await api.api.taste["for-you"].get({ query: { media: "tv" } })
						: await api.api.taste["for-you"].get();
				if (cancelled) return;
				if (res.error || !res.data) {
					setPayload(null);
					setMovies([]);
					return;
				}
				const data = res.data as TasteMatchedDiscoveryPayload;
				const films = moviesFromTastePayload(data);
				const nextGenrePhrase = data.coldStart
					? null
					: (data.genrePhrase ?? null);
				setPayload(data);
				setMovies(films);
				setGenrePhrase(nextGenrePhrase);
				if (isTodayShell) {
					setActiveIndex(
						commitTodayHeroIndex(films, tasteMatchedRailTitle(nextGenrePhrase)),
					);
				}
			} catch {
				if (!cancelled) {
					setPayload(null);
					setMovies([]);
				}
			} finally {
				if (!cancelled) setLoading(false);
			}
		}
		void load();
		return () => {
			cancelled = true;
		};
	}, [initial, isTodayShell, media, sessionUserId]);

	useEffect(() => {
		if (spotlightTmdbId == null) {
			return;
		}
		let cancelled = false;
		void fetchListingTitleLogoPath(media, spotlightTmdbId).then((logoPath) => {
			if (cancelled || !logoPath) return;
			setMovies((prev) =>
				prev.some(
					(film) =>
						film.tmdbId === spotlightTmdbId && film.logoPath !== logoPath,
				)
					? prev.map((film) =>
							film.tmdbId === spotlightTmdbId ? { ...film, logoPath } : film,
						)
					: prev,
			);
		});
		return () => {
			cancelled = true;
		};
	}, [media, spotlightTmdbId]);

	useEffect(() => {
		if (spotlightTmdbId == null) {
			return;
		}
		let cancelled = false;
		void fetchListingTrailer(media, spotlightTmdbId).then((row) => {
			if (cancelled || !row?.trailerKey) return;
			setMovies((prev) =>
				prev.some(
					(film) =>
						film.tmdbId === spotlightTmdbId &&
						(film.trailerKey !== row.trailerKey ||
							film.trailerSite !== row.trailerSite),
				)
					? prev.map((film) =>
							film.tmdbId === spotlightTmdbId
								? {
										...film,
										trailerKey: row.trailerKey,
										trailerSite: row.trailerSite,
									}
								: film,
						)
					: prev,
			);
		});
		return () => {
			cancelled = true;
		};
	}, [media, spotlightTmdbId]);

	useEffect(() => {
		if (spotlightTmdbId == null) {
			setPriorLogCount(0);
			return;
		}
		let cancelled = false;
		const fetchLogs = media === "tv" ? fetchMyLogsForTv : fetchMyLogsForMovie;
		void fetchLogs(spotlightTmdbId)
			.then((res) => {
				if (cancelled) return;
				const rows = Array.isArray(res.data) ? res.data : [];
				setPriorLogCount(rows.length);
			})
			.catch(() => {
				if (!cancelled) setPriorLogCount(0);
			});
		return () => {
			cancelled = true;
		};
	}, [media, spotlightTmdbId]);

	const removeFromQueue = useCallback((tmdbId: number) => {
		const snapshot = moviesRef.current;
		const index = snapshot.findIndex((film) => film.tmdbId === tmdbId);
		if (index < 0) return false;

		setMovies((prev) => prev.filter((film) => film.tmdbId !== tmdbId));
		setActiveIndex((prev) =>
			activeIndexAfterRemoval(index, prev, snapshot.length - 1),
		);
		backfillSchedulerRef.current?.schedule();
		return true;
	}, []);

	const handleNotInterested = useCallback(
		async (tmdbId: number) => {
			const snapshot = moviesRef.current;
			const activeSnapshot = activeIndexRef.current;
			const index = snapshot.findIndex((film) => film.tmdbId === tmdbId);
			if (index < 0) return;
			if (isTodayShellRef.current) {
				trackTodayPickAction("not_interested", tmdbId, {}, media);
			}

			const remaining = snapshot.filter((film) => film.tmdbId !== tmdbId);
			setMovies(remaining);
			// Read first so a failed dismiss can put the day's pin back, skip included.
			const dayKey = formatDayKey(readViewerTimeZone());
			const previousPin = isTodayShellRef.current
				? readTodayPickContinuity({ media, dayKey })
				: null;
			if (isTodayShellRef.current) {
				// Record the skip before choosing the next day-seeded hero.
				rememberTodayPickSkip(tmdbId, dayKey);
				setActiveIndex(indexAfterLeaving(tmdbId, remaining));
			} else {
				setActiveIndex((prev) =>
					activeIndexAfterRemoval(index, prev, snapshot.length - 1),
				);
			}
			// Not interested may advance immediately — unlike watched / watchlist.
			dispatchPick({ type: "not_interested_advanced" });

			try {
				const excludeTmdbIds = snapshot.map((film) => film.tmdbId);
				const res = await api.api.taste.dismiss.post(
					media === "tv"
						? { tvTmdbId: tmdbId, excludeTmdbIds }
						: { movieTmdbId: tmdbId, excludeTmdbIds },
				);
				if (res.error || !res.data) throw new Error("dismiss failed");
				backfillSchedulerRef.current?.schedule();
			} catch {
				setMovies(snapshot);
				setActiveIndex(activeSnapshot);
				// Drop this tap before restore so persist cannot merge it back in.
				pendingSkipsRef.current = pendingSkipsRef.current.filter(
					(id) => id !== tmdbId,
				);
				if (previousPin) {
					persistTodayPickContinuity({
						film: previousPin.film,
						reason: previousPin.reason,
						media,
						dayKey: previousPin.dayKey || dayKey,
						skippedIds: previousPin.skippedIds,
						completedVia: previousPin.completedVia,
						pendingLogId: previousPin.pendingLogId,
					});
				}
				toast.failed("Couldn't update suggestions", () =>
					handleNotInterested(tmdbId),
				);
			}
		},
		[genrePhrase, media, sessionUserId],
	);

	const handleTitleConsumed = useCallback(
		(tmdbId: number) => {
			// Today records complete in place — the complete-phase effect then advances.
			if (isTodayShell && tmdbId === spotlightTmdbIdRef.current) {
				dispatchPick({ type: "consumed_elsewhere", tmdbId });
				return;
			}
			removeFromQueue(tmdbId);
			void refreshRailFromDiary(tmdbId);
		},
		[isTodayShell, refreshRailFromDiary, removeFromQueue],
	);

	/** Retire the finished title and show the next day-seeded hero (or `targetTmdbId` when chosen). */
	const handlePickAnother = useCallback(
		(targetTmdbId?: number) => {
			const completedId = todayPickCompletedTmdbId(pickStateRef.current);
			// Only a real transition counts — the reducer ignores it while active.
			if (completedId != null) {
				trackTodayPickAction(
					"pick_another",
					completedId,
					{
						chosenFromRail: targetTmdbId != null,
					},
					media,
				);
			}
			const dayKey = formatDayKey(readViewerTimeZone());
			const reason = tasteMatchedRailTitle(genrePhrase);
			const spotlightId = spotlightTmdbIdRef.current;
			// Skip, do not clear — clearing deletes the day's skipped ids.
			if (spotlightId != null) {
				rememberTodayPickSkip(spotlightId, dayKey);
			}
			dispatchPick({ type: "pick_another" });
			if (completedId == null) return;
			advancedCompleteTmdbIdRef.current = completedId;
			const remaining = moviesRef.current.filter(
				(film) => film.tmdbId !== completedId,
			);
			if (targetTmdbId != null) {
				const pin = readTodayPickContinuity({ media, dayKey });
				const target = remaining.find((film) => film.tmdbId === targetTmdbId);
				if (target) {
					persistTodayPickContinuity({
						film: target,
						reason,
						media,
						dayKey,
						skippedIds: pin?.skippedIds ?? [],
					});
				}
			}
			setMovies(remaining);
			setActiveIndex(commitTodayHeroIndex(remaining, reason));
			backfillSchedulerRef.current?.schedule();
		},
		[genrePhrase, media, sessionUserId],
	);

	const handleAddToWatchlist = useCallback(
		async function run() {
			if (!spotlight || watchlistBusy) return;
			setWatchlistBusy(true);
			try {
				const result = await postWatchlistAdd(
					media === "tv"
						? { tvId: spotlight.tmdbId }
						: { movieId: spotlight.tmdbId },
				);
				if (!result.ok) throw new Error("watchlist failed");
				announceSavedFlight({
					imageUrl: tmdbPosterUrlFromPath(spotlight.posterPath, "w342"),
				});
				if (isTodayShell) {
					trackTodayPickAction("watchlist", spotlight.tmdbId, {}, media);
					dispatchPick({ type: "watchlisted", tmdbId: spotlight.tmdbId });
				} else {
					handleTitleConsumed(spotlight.tmdbId);
				}
			} catch {
				toast.failed("Couldn't add this to your watchlist", () => run());
			} finally {
				setWatchlistBusy(false);
			}
		},
		[handleTitleConsumed, isTodayShell, media, spotlight, watchlistBusy],
	);

	const handleOpenQuickLog = useCallback(() => {
		if (!spotlight) return;
		const posterUrl =
			tmdbPosterUrlFromPath(spotlight.posterPath, "w342") ?? undefined;
		openQuickLog({
			...(media === "tv"
				? {
						tvId: spotlight.tmdbId,
						logScope: "show" as const,
					}
				: { movieId: spotlight.tmdbId }),
			movieTitle: spotlight.title,
			posterUrl,
			averageRating: spotlight.communityAverage ?? undefined,
			priorLogCount,
			rewatch: priorLogCount > 0,
			onSuccess: (result) => {
				if (isTodayShell) {
					if (media === "tv") {
						trackTodayPickAction("watched", spotlight.tmdbId, {}, media);
						// TV Quick Log already collected the rating — settle in this handler.
						dispatchPick({
							type: "logged",
							tmdbId: spotlight.tmdbId,
							logId: null,
						});
						dispatchPick({ type: "rating_settled" });
						dispatchTasteTitleConsumed({
							tmdbId: spotlight.tmdbId,
							via: "diary",
							media: "tv",
						});
						return;
					}
					dispatchPick({
						type: "logged",
						tmdbId: spotlight.tmdbId,
						logId: result?.logId ?? null,
					});
					return;
				}
				handleTitleConsumed(spotlight.tmdbId);
			},
		});
	}, [
		handleTitleConsumed,
		isTodayShell,
		media,
		openQuickLog,
		priorLogCount,
		spotlight,
	]);

	/** Today **Watched** — saves the diary log immediately (no sheet); rating comes after. */
	const handleInstantWatched = useCallback(
		async function run() {
			if (!spotlight || instantLogBusy) return;
			const tmdbId = spotlight.tmdbId;
			setInstantLogBusy(true);
			try {
				const result = await postLog(
					buildTodayInstantLogPayload({
						tmdbId,
						priorLogCount,
						todayYmd: formatTodayYmd(),
					}),
				);
				if (!result.ok) {
					console.error("[today] instant log failed", result.error);
					throw new Error("instant log failed");
				}
				const created = result.data as { id?: unknown } | null;
				trackTodayPickAction(
					"watched",
					tmdbId,
					{
						rewatch: priorLogCount > 0,
					},
					media,
				);
				const logId = typeof created?.id === "string" ? created.id : null;
				// Stay on just_logged — do not mark consumed until the rating step settles.
				dispatchPick({
					type: "logged",
					tmdbId,
					logId,
				});
				const dayKey = formatDayKey(readViewerTimeZone());
				const pin = readTodayPickContinuity({ media, dayKey });
				persistTodayPickContinuity({
					film: spotlight,
					reason: pin?.reason ?? tasteMatchedRailTitle(genrePhrase),
					media,
					dayKey,
					skippedIds: pin?.skippedIds ?? [],
					pendingLogId: logId,
				});
				setPriorLogCount((count) => count + 1);
				dispatchTodayWeekRefresh();
			} catch {
				toast.failed("Couldn't add this to your diary", () => run());
			} finally {
				setInstantLogBusy(false);
			}
		},
		[
			genrePhrase,
			instantLogBusy,
			media,
			priorLogCount,
			sessionUserId,
			spotlight,
		],
	);

	/** Deletes the log Today just created and reopens the pick's actions. */
	const handleUndoLog = useCallback(async () => {
		const state = pickStateRef.current;
		if (state.phase !== "just_logged" || !state.logId || undoBusy) return;
		setUndoBusy(true);
		try {
			const result = await deleteLog(state.logId);
			if (!result.ok) {
				console.error("[today] undo log failed", result.error);
				throw new Error("undo failed");
			}
			trackTodayPickAction("undo", state.tmdbId, {}, media);
			dispatchPick({ type: "undo" });
			const dayKey = formatDayKey(readViewerTimeZone());
			const pin = readTodayPickContinuity({ media, dayKey });
			const undoneId = state.tmdbId;
			const film =
				moviesRef.current.find((row) => row.tmdbId === undoneId) ??
				(pin?.film.tmdbId === undoneId ? pin.film : undefined);
			pendingSkipsRef.current = pendingSkipsRef.current.filter(
				(id) => id !== undoneId,
			);
			// Keep the day's pin; drop this id from skips and restore its index.
			if (film) {
				persistTodayPickContinuity({
					film,
					reason: pin?.reason ?? tasteMatchedRailTitle(genrePhrase),
					media,
					dayKey,
					skippedIds: (pin?.skippedIds ?? []).filter((id) => id !== undoneId),
					pendingLogId: null,
					completedVia: null,
				});
			}
			const restoredIndex = moviesRef.current.findIndex(
				(row) => row.tmdbId === undoneId,
			);
			if (restoredIndex >= 0) {
				setActiveIndex(restoredIndex);
			}
			setPriorLogCount((count) => Math.max(0, count - 1));
			dispatchTodayWeekRefresh();
			focusMoreAfterUndoRef.current = true;
		} catch {
			toast.error("Couldn't undo. The film is still in your diary.");
		} finally {
			setUndoBusy(false);
		}
	}, [genrePhrase, media, sessionUserId, undoBusy]);

	/** Clear the pending rating pin, then settle so the complete effect can skip. */
	const handleRatingSettled = useCallback(() => {
		const state = pickStateRef.current;
		const tmdbId =
			state.phase === "just_logged" ? state.tmdbId : spotlightTmdbIdRef.current;
		const dayKey = formatDayKey(readViewerTimeZone());
		const pin = readTodayPickContinuity({ media, dayKey });
		const film =
			(tmdbId != null
				? moviesRef.current.find((row) => row.tmdbId === tmdbId)
				: undefined) ??
			(pin && tmdbId != null && pin.tmdbId === tmdbId ? pin.film : undefined);
		if (film) {
			persistTodayPickContinuity({
				film,
				reason: pin?.reason ?? tasteMatchedRailTitle(genrePhrase),
				media,
				dayKey,
				skippedIds: pin?.skippedIds ?? [],
				pendingLogId: null,
			});
		}
		dispatchPick({ type: "rating_settled" });
		if (tmdbId != null) {
			dispatchTasteTitleConsumed({ tmdbId, via: "diary", media });
		}
	}, [genrePhrase, media, sessionUserId]);

	const quickLogLabel = isTodayShell
		? priorLogCount > 0
			? "Log a rewatch"
			: "Watched"
		: priorLogCount > 0
			? "Rewatch"
			: "Add to Watched";

	useEffect(() => {
		const onConsumed = (event: Event) => {
			const detail = (event as CustomEvent<TasteTitleConsumedDetail>).detail;
			if (detail?.tmdbId == null) return;
			// Missing media is a movie event — TV completion must not clear a film pick.
			const eventMedia = detail.media ?? "movie";
			if (eventMedia !== media) return;
			handleTitleConsumed(detail.tmdbId);
		};
		window.addEventListener(TASTE_TITLE_CONSUMED_EVENT, onConsumed);
		return () =>
			window.removeEventListener(TASTE_TITLE_CONSUMED_EVENT, onConsumed);
	}, [handleTitleConsumed, media]);

	const pickDone =
		isTodayShell &&
		pickState.phase !== "active" &&
		pickState.tmdbId === spotlightTmdbId;
	const pickStatusCopy = pickDone ? todayPickStatusCopy(pickState) : null;

	const pickPhase = pickState.phase;
	const justLoggedId =
		pickDone && pickState.phase === "just_logged" ? pickState.logId : null;

	useEffect(() => {
		if (!isTodayShell || pickState.phase !== "complete") return;
		const completedId = pickState.tmdbId;
		if (advancedCompleteTmdbIdRef.current === completedId) return;
		advancedCompleteTmdbIdRef.current = completedId;
		const dayKey = formatDayKey(readViewerTimeZone());
		// just_logged stays put until rating settles — only complete advances.
		rememberTodayPickSkip(completedId, dayKey);
		const remaining = moviesRef.current.filter(
			(film) => film.tmdbId !== completedId,
		);
		setMovies(remaining);
		setActiveIndex(indexAfterLeaving(completedId, remaining));
		dispatchPick({ type: "pick_another" });
		backfillSchedulerRef.current?.schedule();
	}, [genrePhrase, isTodayShell, media, pickState, sessionUserId]);

	useEffect(() => {
		// Undo remounts the actions — return focus to Watched, where the patron started.
		if (pickPhase === "active" && focusMoreAfterUndoRef.current) {
			focusMoreAfterUndoRef.current = false;
			moreButtonRef.current?.focus();
			return;
		}
	}, [pickPhase]);

	const todayShowsEmptyTile =
		!payload ||
		payload.coldStart ||
		(tasteHeroIsEmpty(movies) && !queueQualifiedRef.current) ||
		!spotlight;
	useTrackImpressionOnce(
		"today.pick.viewed",
		{
			state: payload == null ? "error" : todayShowsEmptyTile ? "empty" : "pick",
			tmdbId: todayShowsEmptyTile ? null : spotlightTmdbId,
		},
		isTodayShell && !loading,
	);

	if (loading) return <HomeTasteMatchedHeroSkeleton media={media} />;
	if (isTodayShell) {
		if (todayShowsEmptyTile) {
			return (
				<TodayPickEmptyTile
					failed={payload == null}
					media={media}
					onRetry={() => void handleRetryPick()}
				/>
			);
		}
	} else if (
		!payload ||
		payload.coldStart ||
		tasteHeroIsEmpty(movies) ||
		!spotlight
	) {
		return null;
	}

	const shownItems = movies
		.filter((film) => cardOrder.includes(film.tmdbId))
		.map((film) => suggestionItemFromFilm(film, media));
	const hasAverage =
		spotlight.communityAverage != null &&
		(spotlight.communityRatingsCount ?? 0) > 0 &&
		Number.isFinite(spotlight.communityAverage);
	const displayAverage = hasAverage
		? clampLogRatingDisplay(spotlight.communityAverage ?? 0)
		: null;

	const handleSettle = (tmdbId: number) => {
		setPatronMoved(true);
		// Moving on from a finished card retires it, as the old strip did.
		if (pickDone) {
			handlePickAnother(tmdbId);
			return;
		}
		const index = movies.findIndex((film) => film.tmdbId === tmdbId);
		if (index >= 0) setActiveIndex(index);
	};

	const handleOpenDetail = (film: TasteMatchMovie) => {
		if (!isTodayShell) return;
		trackTodayPickAction("open_detail", film.tmdbId, {}, media);
		const dayKey = formatDayKey(readViewerTimeZone());
		persistTodayPickContinuity({
			film,
			reason: tasteMatchedRailTitle(genrePhrase),
			media,
			dayKey,
			skippedIds: readTodayPickContinuity({ media, dayKey })?.skippedIds ?? [],
		});
	};

	const openCard = (tmdbId: number) => {
		const film = movies.find((row) => row.tmdbId === tmdbId);
		if (film) handleOpenDetail(film);
	};

	// The card moves to the rating as soon as Watched is pressed, not when the save lands.
	const finishedId = pickDone || instantLogBusy ? spotlight.tmdbId : null;
	const spotlightStep: SuggestionStep =
		justLoggedId || instantLogBusy ? "rate" : pickDone ? "done" : "choose";
	const statusCopy =
		pickStatusCopy ?? (instantLogBusy ? "Added to your diary" : null);
	const finishedStatus = statusCopy ? (
		<p className="flex items-center gap-1 font-medium text-pure-white text-sm sm:text-base">
			<CheckGlyph12 aria-hidden className="mr-1" />
			{statusCopy}
			{spotlightStep === "rate" ? (
				<button
					type="button"
					className="pointer-events-auto relative inline-flex cursor-pointer items-center rounded-full px-2.5 py-1 text-pure-white/70 outline-none transition-colors duration-150 before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-2 focus-visible:ring-pure-white disabled:pointer-events-none motion-reduce:transition-none [@media(hover:hover)]:hover:text-pure-white"
					disabled={undoBusy || !justLoggedId}
					onClick={() => void handleUndoLog()}
				>
					Undo
				</button>
			) : null}
		</p>
	) : null;

	return (
		<>
			{isTodayShell ? (
				<p className="sr-only" aria-live="polite">
					{pickStatusCopy ?? ""}
				</p>
			) : null}
			<SuggestionCards
				items={shownItems}
				order={cardOrder}
				activeId={spotlight.tmdbId}
				isOpen={isOpenSide}
				label={media === "tv" ? "Suggested shows" : "Suggested films"}
				patronMoved={patronMoved}
				finishedId={finishedId}
				status={finishedStatus}
				onSettle={handleSettle}
				onOpen={openCard}
				renderEyebrow={(id) => {
					const film = movies.find((row) => row.tmdbId === id);
					const isToday = isTodayShell && id === todayPickId;
					return (
						<SuggestionReasonEyebrow
							lead={isToday ? "Today’s pick" : null}
							titles={film ? filmReasonTitles(film, media) : []}
						/>
					);
				}}
				renderActions={(item) => {
					const isSpotlight = item.id === spotlight.tmdbId;
					return (
						<SuggestionActions
							step={isSpotlight ? spotlightStep : "choose"}
							logId={isSpotlight ? justLoggedId : null}
							averageRating={displayAverage}
							watchlistBusy={isSpotlight && watchlistBusy}
							onAddToWatchlist={() => void handleAddToWatchlist()}
							onRated={handleRatingSettled}
							onNext={() => handlePickAnother()}
							menu={{
								title: item.title,
								triggerRef: isSpotlight ? moreButtonRef : undefined,
								items: [
									{
										label: isSpotlight ? quickLogLabel : "Watched",
										Icon: EyeGlyph18,
										// A film saves at once and asks for a rating here. A show
										// opens Quick Log, because it needs the season or episode.
										onSelect:
											isTodayShell && media !== "tv"
												? () => void handleInstantWatched()
												: handleOpenQuickLog,
									},
									{
										label: "Not interested",
										Icon: ThumbsDownGlyph18,
										onSelect: () => void handleNotInterested(item.id),
									},
									{
										label: media === "tv" ? "Open show page" : "Open film page",
										Icon: ClapperboardGlyph18,
										onSelect: () => {
											openCard(item.id);
											router.push(item.href as Route);
										},
									},
								],
							}}
						/>
					);
				}}
			/>
		</>
	);
}
