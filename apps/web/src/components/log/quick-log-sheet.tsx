"use client";

import { Button } from "@still/ui/components/button";
import { Input } from "@still/ui/components/input";
import { Label } from "@still/ui/components/label";
import { cn } from "@still/ui/lib/utils";
import { Loader2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { LogAdvancedRating } from "@/components/log/log-advanced-rating";
import { LogRatingHeroSlider } from "@/components/log/log-rating-hero-slider";
import { QuickLogCelebrationStrip } from "@/components/log/quick-log-celebration-strip";
import { QuickLogPosterStack } from "@/components/log/quick-log-poster-stack";
import { QuickLogRatingMetaRow } from "@/components/log/quick-log-rating-meta-row";
import { QuickLogRemoveConfirmDialog } from "@/components/log/quick-log-remove-confirm-dialog";
import { TvLogScopePicker } from "@/components/log/tv-log-scope-picker";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import { LogPlayingRow } from "@/components/music/log-playing";
import { useReviewComposer } from "@/components/review/review-composer";
import {
	type ContentVisibility,
	VisibilitySelect,
} from "@/components/review/visibility-select";
import { ModalSheetScrollScrims } from "@/components/ui/modal-sheet-scroll-scrims";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { playPageWave } from "@/components/ui/sense-distortion-wave";
import {
	getAppMobileVaulServerSnapshot,
	getAppMobileVaulSnapshot,
	subscribeAppMobileVaul,
} from "@/lib/app-mobile-vaul";
import {
	APP_MODAL_POPOVER_POSITIONER_CLASS,
	MODAL_SHEET_SCROLL_CLASS,
} from "@/lib/app-modal-layer";
import {
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
	useDetailActionMotion,
} from "@/lib/detail-action-motion";
import type { HomeVenue } from "@/lib/home-venue";
import {
	categoryRatingsPatch,
	type LogCategoryRatings,
} from "@/lib/log-category-ratings";
import {
	clampLogRatingDisplay,
	logRatingToDisplay,
	logRatingToStored,
} from "@/lib/log-rating";
import { formatTodayYmd, isValidYmd } from "@/lib/log-watched-date";
import type { MyTvLog } from "@/lib/my-tv-log";
import {
	quickLogSheetHeading,
	quickLogSubmitLabel,
} from "@/lib/quick-log-copy";
import { shouldRefreshRouteAfterMutation } from "@/lib/router-refresh-after-mutation";
import { SHEET_FIELD_CLASS, SHEET_FIELD_LABEL_CLASS } from "@/lib/sheet-chrome";
import {
	deleteLog,
	fetchMoviesSearch,
	patchLog,
	postLog,
} from "@/lib/still-api-fetch";
import { dispatchTasteTitleConsumed } from "@/lib/taste-title-consumed-events";
import { tmdbSetupHint } from "@/lib/tmdb-config";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import { dispatchTodayWeekRefresh } from "@/lib/today-week-pulse";
import { countTvLogsInScope } from "@/lib/tv-log-scope-prior";
import type { TvLogScope } from "@/lib/tv-watch-types";
import { useLatestFormRun } from "@/lib/use-latest-form-run";
import { useLockDrawerScroll } from "@/lib/use-lock-drawer-scroll";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

/** Max note length — keep in sync with `apps/server` log create validation. */
const NOTE_MAX = 500;

const DEFAULT_RATING = 7;
const MANUAL_RATING_LABEL = "Editing the rating manually";

type MovieHit = {
	id: number;
	title: string;
	year?: string;
	poster_url: string | null;
};

/** Top + bottom edge fades on the catalog-pick results list — softens the max-height clip. */
function QuickLogSearchResultsScrims({
	showHeaderFade,
	showFooterFade,
}: {
	showHeaderFade: boolean;
	showFooterFade: boolean;
}) {
	return (
		<>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-linear-to-b from-25% from-background via-background/85 to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					showHeaderFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 z-10 h-12 bg-linear-to-t from-15% from-background/95 via-background/25 to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					showFooterFade ? "opacity-100" : "opacity-0",
				)}
			/>
		</>
	);
}

export type QuickLogArgs = {
	movieId?: number;
	/** TMDb TV id — mutually exclusive with `movieId` for new logs; same numeric space as films on TMDb. */
	tvId?: number;
	movieTitle?: string;
	posterUrl?: string | null;
	/** TMDb or Sense community average on 0–10 for the ghost bar under the slider. */
	averageRating?: number | null;
	/**
	 * TV show or season log. Stored tenths of the child average.
	 * The slider opens here until the patron moves it.
	 */
	derivedRating?: number | null;
	/**
	 * Label under the slider while it still sits on `derivedRating`.
	 * Example: "Average of 2 seasons".
	 */
	derivedScoreNote?: string | null;
	/**
	 * When set, the sheet PATCHes this row instead of POSTing a new log (same form as create).
	 */
	logId?: string;
	/** ISO watched timestamp — prefills the date picker when editing. */
	watchedAt?: string;
	/** Stored API rating (tenths or legacy 1–10). */
	rating?: number | null;
	/** Saved Advanced rating scores (stored tenths): prefills the parts when editing. */
	categoryRatings?: LogCategoryRatings | null;
	note?: string | null;
	liked?: boolean;
	rewatch?: boolean;
	/** Prefills **Where did you watch** when editing. */
	watchVenue?: HomeVenue;
	/** When logging again after an existing diary row — defaults rewatch on. */
	priorLogCount?: number;
	/** Patron already favorited this title — prefill/hide re-add on rewatch compose. */
	priorLiked?: boolean;
	/** TV only — recompute rewatch when scope/season/episode changes in the sheet. */
	priorTvLogs?: MyTvLog[];
	/** TV diary scope — defaults to whole show when omitted. */
	logScope?: "show" | "season" | "episode";
	seasonNumber?: number;
	episodeNumber?: number;
	/** Prefills the visibility picker when editing an existing log. */
	visibility?: "public" | "followers" | "friends" | "private";
	/**
	 * Diary episode dialog sits at `z-[250]`. Raise this sheet above that layer
	 * without lowering the dialog.
	 */
	aboveAppModal?: boolean;
	/** `logId` is set only for a freshly created log (edits and removals omit it). */
	onSuccess?: (result?: QuickLogSuccessResult) => void;
};

export type QuickLogSuccessResult = {
	logId: string | null;
};

/** Post-log micro-moment — keeps the sheet open after a successful create. */
type QuickLogCelebrationState = {
	logId: string;
	title: string;
	movieId: number | null;
	posterUrl: string | null;
	averageRating: number | null;
	ratingStored: number | null;
	/** Categories were rated in the sheet — skip the post-save category step. */
	categoriesRated: boolean;
};

type Store = {
	isOpen: boolean;
	args: QuickLogArgs | null;
	open: (args?: QuickLogArgs) => void;
	close: () => void;
};

export const useQuickLog = create<Store>((set) => ({
	isOpen: false,
	args: null,
	open: (args) => set({ isOpen: true, args: args ?? {} }),
	close: () => set({ isOpen: false, args: null }),
}));

/** Mobile tab bar + detail sheets — Vaul drawer below Tailwind `md`. */
function useMobileQuickLogVaul() {
	return useSyncExternalStore(
		subscribeAppMobileVaul,
		getAppMobileVaulSnapshot,
		getAppMobileVaulServerSnapshot,
	);
}

function ymdToNoonIso(ymd: string): string {
	return new Date(`${ymd}T12:00:00`).toISOString();
}

/** Local calendar day for `<input type="date">` — avoids UTC `slice(0,10)` off-by-one. */
function isoToLocalYmd(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return formatTodayYmd();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

function posterSrcFromPath(path: string | null | undefined): string | null {
	if (!path) return null;
	if (path.startsWith("http")) return path;
	const fragment = path.startsWith("/") ? path : `/${path}`;
	return `https://image.tmdb.org/t/p/w342${fragment}`;
}

/** Mirrors server `validateTvLogScope` — blocks submit until season/episode picks are set. */
function tvLogScopeIsComplete(
	scope: TvLogScope,
	seasonNumber: number | null,
	episodeNumber: number | null,
): boolean {
	if (scope === "show") return true;
	if (scope === "season") return seasonNumber != null;
	if (scope === "episode") {
		return seasonNumber != null && episodeNumber != null;
	}
	return false;
}

function tvLogScopePayload(
	scope: TvLogScope,
	seasonNumber: number | null,
	episodeNumber: number | null,
) {
	return {
		logScope: scope,
		...(scope !== "show" && seasonNumber != null ? { seasonNumber } : {}),
		...(scope === "episode" && episodeNumber != null ? { episodeNumber } : {}),
	};
}

/**
 * Cinematic log / edit sheet — rating slider, watch venue, rewatch, and favorite.
 * Mounted in `AppShell` so any client surface can open it via `useQuickLog`.
 */
/** Title-level favorite before composing a new rewatch log (not the new row's `liked`). */
function resolvePriorTitleFavorited(
	args: QuickLogArgs,
	scopedPrior: number,
): boolean {
	if (args.logId) return Boolean(args.liked);
	if (args.priorLiked != null) return Boolean(args.priorLiked);
	if (args.liked != null) return Boolean(args.liked);
	if (args.priorTvLogs?.some((row) => row.liked)) return true;
	void scopedPrior;
	return false;
}

export function QuickLogRoot() {
	const { isOpen, args, close } = useQuickLog();
	const openReviewComposer = useReviewComposer((s) => s.open);
	const isMobileVaul = useMobileQuickLogVaul();
	const router = useRouter();
	const pathname = usePathname();
	// Stays true through the close animation so the sheet does not slip under the
	// episode dialog (`z-[250]`) for one frame.
	const [paintAboveModal, setPaintAboveModal] = useState(false);
	const [movieId, setMovieId] = useState<number | null>(null);
	const [tvId, setTvId] = useState<number | null>(null);
	const [movieTitle, setMovieTitle] = useState("");
	const [posterUrl, setPosterUrl] = useState<string | null>(null);
	const [averageRating, setAverageRating] = useState<number | null>(null);
	const [derivedScoreNote, setDerivedScoreNote] = useState<string | null>(null);
	const [derivedRating, setDerivedRating] = useState<number | null>(null);
	const [ratingManuallyEdited, setRatingManuallyEdited] = useState(false);
	const [watchedDate, setWatchedDate] = useState(formatTodayYmd());
	const [ratingDisplay, setRatingDisplay] = useState(DEFAULT_RATING);
	const [includeRating, setIncludeRating] = useState(true);
	const [note, setNote] = useState("");
	const [watchVenue, setWatchVenue] = useState<HomeVenue>("streaming");
	const [liked, setLiked] = useState(false);
	/** Advanced rating — per-category scores (stored tenths), saved with the log. */
	const [categoryRatings, setCategoryRatings] = useState<LogCategoryRatings>(
		{},
	);
	const [rewatch, setRewatch] = useState(false);
	/** Rewatch compose when the title is already on the patron Favorites list. */
	const [titleAlreadyFavorited, setTitleAlreadyFavorited] = useState(false);
	const [logScope, setLogScope] = useState<TvLogScope>("show");
	const [seasonNumber, setSeasonNumber] = useState<number | null>(null);
	const [episodeNumber, setEpisodeNumber] = useState<number | null>(null);
	const [saving, setSaving] = useState(false);
	// The step that shows a saved log, held until the Sweep's band has crossed the page.
	const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
	const [removing, setRemoving] = useState(false);
	const [visibility, setVisibility] = useState<ContentVisibility>(
		args?.visibility ?? "public",
	);
	const [visibilityTouched, setVisibilityTouched] = useState(false);
	const [celebration, setCelebration] =
		useState<QuickLogCelebrationState | null>(null);

	const [searchQuery, setSearchQuery] = useState("");
	const [searchResults, setSearchResults] = useState<MovieHit[]>([]);
	const [searching, setSearching] = useState(false);
	const [searchHint, setSearchHint] = useState<string | null>(null);

	const needsCatalogPick =
		args != null &&
		args.logId == null &&
		args.movieId == null &&
		args.tvId == null;
	const isEditMode = Boolean(args?.logId);
	const reduceMotion = useReducedMotion();
	const _detailMotion = useDetailActionMotion();
	const _metaRowLayoutTransition = reduceMotion
		? { duration: 0 }
		: { type: "spring" as const, stiffness: 420, damping: 32 };
	/**
	 * Defer shared-layout / `layout` until the sheet entrance finishes — parent scale+y
	 * otherwise projects venue pill + meta row controls from the wrong origin on open.
	 */
	const [_sheetLayoutActive, setSheetLayoutActive] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const searchResultsScrollRef = useRef<HTMLDivElement>(null);
	const metaRowRef = useRef<HTMLDivElement>(null);
	/** Skip first TV scope effect pass so `args.rewatch` is not cleared on open. */
	const tvScopeEffectReady = useRef(false);
	const scrollContentKey = [
		needsCatalogPick,
		tvId,
		logScope,
		seasonNumber,
		episodeNumber,
		searchResults.length,
	].join("|");
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		isOpen,
		scrollContentKey,
	);
	const searchResultsContentKey = searchResults.map((m) => m.id).join(",");
	const {
		showHeaderFade: showSearchHeaderFade,
		showFooterFade: showSearchFooterFade,
	} = useSheetScrollFades(
		searchResultsScrollRef,
		searchResults.length > 0,
		searchResultsContentKey,
	);

	const showSheet = Boolean(isOpen && args);
	// Diary episode dialog asks for a higher layer. Latch it before paint, and
	// keep it until the close animation finishes.
	if (args?.aboveAppModal && !paintAboveModal) {
		setPaintAboveModal(true);
	}
	if (isOpen && args && !args.aboveAppModal && paintAboveModal) {
		setPaintAboveModal(false);
	}
	const raiseAboveModal = Boolean(args?.aboveAppModal) || paintAboveModal;
	const modalPopoverPositioner = raiseAboveModal
		? APP_MODAL_POPOVER_POSITIONER_CLASS
		: undefined;
	useLockDrawerScroll(isMobileVaul && showSheet);

	/** transitions.dev avatar-group-hover — screening pills + favorite comb lift. */
	const setMetaAvatarShifts = useCallback(
		(activeIdx: number | null, phase: "in" | "out") => {
			const root = metaRowRef.current;
			if (!root) return;

			const styles = getComputedStyle(root);
			const readNum = (name: string, fallback: number) => {
				const parsed = Number.parseFloat(styles.getPropertyValue(name).trim());
				return Number.isFinite(parsed) ? parsed : fallback;
			};
			const readEase = (name: string, fallback: string) =>
				styles.getPropertyValue(name).trim() || fallback;

			const lift = readNum("--avatar-lift", -3);
			const falloff = readNum("--avatar-falloff", 0.5);
			const scale = readNum("--avatar-scale", 1.03);
			const timing =
				phase === "out"
					? readEase("--avatar-ease-out", "cubic-bezier(0.34, 3.85, 0.64, 1)")
					: readEase("--avatar-ease-in", "cubic-bezier(0.22, 1, 0.36, 1)");

			root.querySelectorAll<HTMLElement>(".t-avatar").forEach((el, index) => {
				el.style.transitionTimingFunction = timing;
				if (activeIdx == null) {
					el.style.setProperty("--shift", "0px");
					el.style.setProperty("--scale-active", "1");
					return;
				}
				const distance = Math.abs(index - activeIdx);
				el.style.setProperty(
					"--shift",
					`${(lift * falloff ** distance).toFixed(3)}px`,
				);
				el.style.setProperty(
					"--scale-active",
					index === activeIdx ? String(scale) : "1",
				);
			});
		},
		[],
	);

	useEffect(() => {
		const root = metaRowRef.current;
		if (!root) return;

		const onOver = (event: MouseEvent) => {
			const items = Array.from(root.querySelectorAll<HTMLElement>(".t-avatar"));
			const activeIdx = items.findIndex((el) =>
				el.contains(event.target as Node),
			);
			if (activeIdx >= 0) {
				setMetaAvatarShifts(activeIdx, "in");
			}
		};
		const onLeave = () => setMetaAvatarShifts(null, "out");

		root.addEventListener("mouseover", onOver);
		root.addEventListener("mouseleave", onLeave);
		return () => {
			root.removeEventListener("mouseover", onOver);
			root.removeEventListener("mouseleave", onLeave);
		};
	}, [setMetaAvatarShifts]);

	useEffect(() => {
		if (!isOpen) {
			setSheetLayoutActive(false);
			return;
		}
		const timer = window.setTimeout(() => setSheetLayoutActive(true), 190);
		return () => clearTimeout(timer);
	}, [isOpen]);

	useEffect(() => {
		if (!isOpen) {
			setMovieId(null);
			setTvId(null);
			setMovieTitle("");
			setPosterUrl(null);
			setAverageRating(null);
			setDerivedScoreNote(null);
			setDerivedRating(null);
			setRatingManuallyEdited(false);
			setWatchedDate(formatTodayYmd());
			setRatingDisplay(DEFAULT_RATING);
			setIncludeRating(true);
			setNote("");
			setWatchVenue("streaming");
			setLiked(false);
			setCategoryRatings({});
			setRewatch(false);
			setTitleAlreadyFavorited(false);
			setLogScope("show");
			setSeasonNumber(null);
			setEpisodeNumber(null);
			setSearchQuery("");
			setSearchResults([]);
			setSearching(false);
			setSearchHint(null);
			setVisibility("public");
			setVisibilityTouched(false);
			setCelebration(null);
			tvScopeEffectReady.current = false;
		}
	}, [isOpen]);

	useEffect(() => {
		if (!isOpen || !args) return;
		if (args.logId) {
			if (typeof args.movieId === "number") {
				setMovieId(args.movieId);
				setTvId(null);
			} else if (typeof args.tvId === "number") {
				setTvId(args.tvId);
				setMovieId(null);
			}
			if (args.movieTitle) setMovieTitle(args.movieTitle);
			setPosterUrl(posterSrcFromPath(args.posterUrl) ?? null);
			setAverageRating(args.averageRating ?? null);
			setDerivedScoreNote(args.derivedScoreNote ?? null);
			setDerivedRating(args.derivedRating ?? null);
			setRatingManuallyEdited(false);
			if (args.watchedAt) setWatchedDate(isoToLocalYmd(args.watchedAt));
			const seeded = logRatingToDisplay(args.derivedRating);
			const display = logRatingToDisplay(args.rating);
			if (seeded != null) {
				setRatingDisplay(seeded);
				setIncludeRating(true);
			} else if (display != null) {
				setRatingDisplay(display);
				setIncludeRating(true);
			} else {
				setRatingDisplay(DEFAULT_RATING);
				setIncludeRating(false);
			}
			setCategoryRatings(args.categoryRatings ?? {});
			setNote(args.note ?? "");
			setLiked(Boolean(args.liked));
			setRewatch(Boolean(args.rewatch));
			setWatchVenue(
				args.watchVenue === "theaters" || args.watchVenue === "streaming"
					? args.watchVenue
					: "streaming",
			);
			setLogScope(args.logScope ?? "show");
			setSeasonNumber(args.seasonNumber ?? null);
			setEpisodeNumber(args.episodeNumber ?? null);
			setVisibility(args.visibility ?? "public");
			setVisibilityTouched(false);
			return;
		}
		if (typeof args.movieId === "number" && args.movieTitle) {
			setMovieId(args.movieId);
			setTvId(null);
			setMovieTitle(args.movieTitle);
		} else if (typeof args.tvId === "number" && args.movieTitle) {
			setTvId(args.tvId);
			setMovieId(null);
			setMovieTitle(args.movieTitle);
		} else {
			setMovieId(null);
			setTvId(null);
			setMovieTitle("");
		}
		setPosterUrl(posterSrcFromPath(args.posterUrl) ?? null);
		setAverageRating(args.averageRating ?? null);
		setDerivedScoreNote(args.derivedScoreNote ?? null);
		setDerivedRating(args.derivedRating ?? null);
		setRatingManuallyEdited(false);
		const seeded = logRatingToDisplay(args.derivedRating);
		if (seeded != null) {
			setRatingDisplay(seeded);
			setIncludeRating(true);
		} else {
			setRatingDisplay(DEFAULT_RATING);
			setIncludeRating(true);
		}
		setNote("");
		const scope = args.logScope ?? "show";
		const scopedPrior =
			args.priorTvLogs != null
				? countTvLogsInScope(args.priorTvLogs, {
						logScope: scope,
						seasonNumber: args.seasonNumber ?? null,
						episodeNumber: args.episodeNumber ?? null,
					})
				: (args.priorLogCount ?? 0);
		const isRewatchCompose = Boolean(args.rewatch) || scopedPrior > 0;
		const priorFavorited = resolvePriorTitleFavorited(args, scopedPrior);
		setTitleAlreadyFavorited(isRewatchCompose && priorFavorited);
		setLiked(isRewatchCompose ? priorFavorited : false);
		// Honor explicit rewatch from rewatch entry points (hero / season row).
		setRewatch(isRewatchCompose);
		tvScopeEffectReady.current = false;
		setWatchVenue("streaming");
		setLogScope(scope);
		setSeasonNumber(args.seasonNumber ?? null);
		setEpisodeNumber(args.episodeNumber ?? null);
	}, [isOpen, args]);

	// TV: recompute rewatch when scope changes after open (not on first paint).
	useEffect(() => {
		if (!isOpen || !args?.priorTvLogs || args.logId || tvId == null) return;
		if (!tvScopeEffectReady.current) {
			tvScopeEffectReady.current = true;
			return;
		}
		const count = countTvLogsInScope(args.priorTvLogs, {
			logScope,
			seasonNumber,
			episodeNumber,
		});
		setRewatch(count > 0);
	}, [
		isOpen,
		args?.priorTvLogs,
		args?.logId,
		tvId,
		logScope,
		seasonNumber,
		episodeNumber,
	]);

	useEffect(() => {
		const trimmed = searchQuery.trim();
		if (!trimmed || !needsCatalogPick || !isOpen) {
			setSearchResults([]);
			setSearchHint(null);
			setSearching(false);
			return;
		}
		setSearching(true);
		const ctrl = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const res = await fetchMoviesSearch(trimmed, { signal: ctrl.signal });
				if (ctrl.signal.aborted) return;
				if (res.error) {
					setSearchResults([]);
					setSearchHint(null);
					return;
				}
				const data = res.data as { results?: MovieHit[] } | null;
				setSearchHint(tmdbSetupHint(data));
				const list = (data?.results ?? []).slice(0, 8).map((m) => ({
					id: m.id,
					title: m.title,
					year:
						(m as { release_date?: string }).release_date?.slice(0, 4) ?? "",
					poster_url: m.poster_url,
				}));
				setSearchResults(list);
			} catch {
				if (!ctrl.signal.aborted) {
					setSearchResults([]);
					setSearchHint(null);
				}
			} finally {
				setSearching(false);
			}
		}, 220);
		return () => {
			ctrl.abort();
			clearTimeout(timer);
		};
	}, [searchQuery, needsCatalogPick, isOpen]);

	const canSubmit = useMemo(() => {
		if (movieId == null && tvId == null) return false;
		if (!isValidYmd(watchedDate)) return false;
		if (note.length > NOTE_MAX) return false;
		if (
			tvId != null &&
			!tvLogScopeIsComplete(logScope, seasonNumber, episodeNumber)
		) {
			return false;
		}
		return true;
	}, [
		movieId,
		tvId,
		watchedDate,
		note.length,
		logScope,
		seasonNumber,
		episodeNumber,
	]);

	const handleClose = useCallback(() => {
		setRemoveConfirmOpen(false);
		close();
	}, [close]);

	const handleCelebrationDismiss = useCallback(() => {
		handleClose();
	}, [handleClose]);

	const handleCelebrationWriteReview = useCallback(() => {
		const movieId = celebration?.movieId;
		if (!celebration || movieId == null) return;
		handleClose();
		openReviewComposer({
			movieId,
			movieTitle: celebration.title,
			posterUrl: celebration.posterUrl,
			averageRating: celebration.averageRating,
			diaryLogId: celebration.logId,
			diaryRatingStored: celebration.ratingStored,
		});
	}, [celebration, handleClose, openReviewComposer]);

	const celebrationLogId = celebration?.logId ?? "";

	/** Category panel "Use / Switch to" — the log already exists, so PATCH the overall now. */
	const handleCelebrationApplySuggestion = useCallback(
		async (display: number) => {
			if (!celebrationLogId) return;
			const stored = logRatingToStored(display);
			const result = await patchLog(celebrationLogId, { rating: stored });
			if (!result.ok) {
				console.error(
					"[quick-log] suggested rating patch failed",
					result.error,
				);
				toast.error("Couldn't update your rating");
				return;
			}
			setCelebration((prev) =>
				prev && prev.logId === celebrationLogId
					? { ...prev, ratingStored: stored }
					: prev,
			);
			dispatchTodayWeekRefresh();
			if (shouldRefreshRouteAfterMutation(pathname)) {
				router.refresh();
			}
		},
		[celebrationLogId, pathname, router],
	);

	useEffect(() => {
		if (!isOpen || isMobileVaul) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") handleClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [isOpen, isMobileVaul, handleClose]);

	useEffect(() => {
		if (isOpen || args?.aboveAppModal) return;
		const timeout = window.setTimeout(() => setPaintAboveModal(false), 240);
		return () => window.clearTimeout(timeout);
	}, [isOpen, args?.aboveAppModal]);

	/**
	 * Saves the log. Resolves to the step that shows the result (celebration or close) so the
	 * Sweep button can run it behind its band; resolves to `null` when nothing was saved.
	 */
	/** New logs: a wave crosses the whole page from the pressed button while the panel swaps to the celebration. */
	function finishWithWave(finish: (() => void) | null, source: Element | null) {
		if (!finish) return;
		if (!isEditMode) playPageWave(source);
		finish();
	}

	const latestPersist = useLatestFormRun(isOpen ? args : null, persist);

	/** Retry from a failed save: the open form as it stands, or the one that was closed. */
	function retryPersist(options: { skipDetails: boolean }) {
		return async () => {
			const current = args && latestPersist(args);
			const finish = await (current ?? persist)(options);
			if (current) finishWithWave(finish, null);
		};
	}

	async function persist(options: {
		skipDetails: boolean;
	}): Promise<(() => void) | null> {
		if (!canSubmit || (movieId == null && tvId == null) || !args) return null;
		setSaving(true);
		// Until the slider moves, the number is the live average — don't store it as their score.
		const followingAverage =
			args.derivedRating != null && !ratingManuallyEdited;
		const storedRating = options.skipDetails
			? null
			: followingAverage
				? null
				: includeRating
					? logRatingToStored(ratingDisplay)
					: null;
		const categoryPatch = options.skipDetails
			? null
			: categoryRatingsPatch(args.categoryRatings ?? {}, categoryRatings);

		try {
			if (args.logId) {
				const result = await patchLog(args.logId, {
					watchedAt: ymdToNoonIso(watchedDate),
					rating: storedRating,
					note: options.skipDetails ? null : note.trim() ? note.trim() : null,
					watchVenue: tvId != null ? "streaming" : watchVenue,
					liked: options.skipDetails ? false : liked,
					rewatch: options.skipDetails ? false : rewatch,
					...(categoryPatch ? { categoryRatings: categoryPatch } : {}),
					...(visibilityTouched ? { visibility } : {}),
					...(tvId != null
						? tvLogScopePayload(logScope, seasonNumber, episodeNumber)
						: {}),
				});
				if (!result.ok || !result.data) {
					console.error("[quick-log] patch failed", result.error);
					toast.failed("Couldn't update this log", retryPersist(options));
					return null;
				}
				toast.success("Diary updated", {
					art: { title: movieTitle, posterUrl },
					score: logRatingToDisplay(storedRating),
				});
				// Watched date or rating may have moved in/out of this week.
				dispatchTodayWeekRefresh();
				args.onSuccess?.();
				if (shouldRefreshRouteAfterMutation(pathname)) {
					router.refresh();
				}
				return handleClose;
			}

			if (tvId == null && movieId == null) return null;

			const omitRewatchFavorite =
				!args.logId && rewatch && titleAlreadyFavorited;
			const logPayload = {
				watchedAt: ymdToNoonIso(watchedDate),
				rating: storedRating ?? undefined,
				note: !options.skipDetails && note.trim() ? note.trim() : undefined,
				watchVenue: tvId != null ? "streaming" : watchVenue,
				liked: options.skipDetails
					? undefined
					: omitRewatchFavorite
						? undefined
						: liked || undefined,
				rewatch: options.skipDetails ? undefined : rewatch || undefined,
				...(visibilityTouched ? { visibility } : {}),
				...(tvId != null
					? tvLogScopePayload(logScope, seasonNumber, episodeNumber)
					: {}),
			};

			let result: Awaited<ReturnType<typeof postLog>>;
			if (tvId != null) {
				result = await postLog({ tvId, ...logPayload });
			} else if (movieId != null) {
				result = await postLog({ movieId, ...logPayload });
			} else {
				return null;
			}
			if (!result.ok || !result.data) {
				console.error("[quick-log] post failed", result.error);
				toast.failed("Couldn't save this log", retryPersist(options));
				return null;
			}
			const created = result.data as { id?: string };
			const createdId = typeof created?.id === "string" ? created.id : null;
			// Categories only save onto an existing log — the log itself is already safe.
			if (createdId && categoryPatch) {
				const categoryResult = await patchLog(createdId, {
					categoryRatings: categoryPatch,
				});
				if (!categoryResult.ok) {
					console.error(
						"[quick-log] category ratings failed",
						categoryResult.error,
					);
					toast.failed(
						"Logged, but your category ratings didn't save",
						async () => {
							const retried = await patchLog(createdId, {
								categoryRatings: categoryPatch,
							});
							if (!retried.ok) throw new Error("Category ratings failed");
						},
					);
				}
			}
			toast.success("Added to your diary", {
				art: { title: movieTitle, posterUrl },
				score: logRatingToDisplay(storedRating),
			});
			if (movieId != null) {
				dispatchTasteTitleConsumed({ tmdbId: movieId, via: "diary" });
			}
			if (tvId != null) {
				dispatchTasteTitleConsumed({ tmdbId: tvId, via: "diary", media: "tv" });
			}
			dispatchTodayWeekRefresh();
			args.onSuccess?.({ logId: createdId });
			if (shouldRefreshRouteAfterMutation(pathname)) {
				router.refresh();
			}
			const nextCelebration = {
				logId: createdId ?? "",
				title: movieTitle,
				movieId,
				posterUrl,
				averageRating,
				ratingStored: storedRating,
				categoriesRated: categoryPatch != null,
			};
			return () => setCelebration(nextCelebration);
		} catch (err) {
			console.error(err);
			toast.failed(
				args.logId ? "Couldn't update this log" : "Couldn't save this log",
				retryPersist(options),
			);
			return null;
		} finally {
			setSaving(false);
		}
	}

	async function confirmRemoveFromWatched() {
		const logId = args?.logId;
		if (!logId) return;
		setRemoving(true);
		try {
			const result = await deleteLog(logId);
			if (!result.ok) {
				console.error("[quick-log] delete failed", result.error);
				toast.failed("Couldn't remove from watched", () =>
					confirmRemoveFromWatched(),
				);
				return;
			}
			toast.success("Removed from watched", {
				art: { title: movieTitle, posterUrl },
			});
			setRemoveConfirmOpen(false);
			dispatchTodayWeekRefresh();
			args.onSuccess?.();
			if (
				pathname.startsWith("/home") ||
				pathname.startsWith("/diary") ||
				pathname.startsWith("/profile") ||
				pathname.startsWith("/movies/") ||
				pathname.startsWith("/tv/")
			) {
				router.refresh();
			}
			// A retry can land after this sheet has closed or moved to another title.
			if (latestPersist(args)) handleClose();
		} catch (err) {
			console.error("[quick-log] delete failed", err);
			toast.failed("Couldn't remove from watched", () =>
				confirmRemoveFromWatched(),
			);
		} finally {
			setRemoving(false);
		}
	}

	if (!isMobileVaul && !args) return null;

	const isSeriesLog = tvId != null;
	const heading = isEditMode
		? "Update your screening"
		: quickLogSheetHeading({
				isSeries: isSeriesLog,
				rewatch,
				logScope,
			});
	const scoreCaption =
		derivedRating != null && ratingManuallyEdited
			? MANUAL_RATING_LABEL
			: derivedScoreNote;

	const primaryLabel = isEditMode
		? "Save"
		: quickLogSubmitLabel({
				isSeries: isSeriesLog,
				rewatch,
				logScope,
			});

	const quickLogFormFields = (
		<>
			{needsCatalogPick ? (
				<div className="mb-6 space-y-2">
					<LogPlayingRow className="mb-4 bg-background" onOpen={handleClose} />
					<Label htmlFor="quick-log-search" className={SHEET_FIELD_LABEL_CLASS}>
						Pick a film
					</Label>
					<Input
						id="quick-log-search"
						type="search"
						autoComplete="off"
						spellCheck={false}
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						placeholder="Search by title…"
						className={SHEET_FIELD_CLASS}
					/>
					{searchHint ? (
						<p className="text-center text-amber-600 text-xs">{searchHint}</p>
					) : null}
					{searching ? (
						<p className="text-center text-muted-foreground text-xs">
							Searching…
						</p>
					) : searchQuery.trim() && searchResults.length === 0 ? (
						<p className="text-center text-muted-foreground text-xs">
							No matches — try another title.
						</p>
					) : null}
					{/* Inset surface only when there are hits — empty box read as a separator. */}
					{searchResults.length > 0 ? (
						<div className="relative min-h-0 overflow-hidden rounded-2xl bg-background">
							<QuickLogSearchResultsScrims
								showHeaderFade={showSearchHeaderFade}
								showFooterFade={showSearchFooterFade}
							/>
							<div
								ref={searchResultsScrollRef}
								className="scrollbar-none max-h-48 min-h-0 touch-pan-y overflow-y-auto overscroll-y-contain p-1 [-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
								data-lenis-prevent
							>
								<ul className="space-y-0.5">
									{searchResults.map((m) => (
										<li key={m.id}>
											<button
												type="button"
												className={cn(
													"flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm transition-colors duration-200 ease-out motion-reduce:transition-none",
													"[@media(hover:hover)]:hover:bg-card",
													"focus-visible:bg-card focus-visible:outline-none",
												)}
												onClick={() => {
													setMovieId(m.id);
													setTvId(null);
													setMovieTitle(
														m.title + (m.year ? ` (${m.year})` : ""),
													);
													setPosterUrl(m.poster_url);
													setSearchQuery("");
													setSearchResults([]);
												}}
											>
												<div className="relative aspect-2/3 h-11 shrink-0 overflow-hidden rounded-lg bg-muted/30">
													{m.poster_url ? (
														<Image
															src={tmdbCorsSrc(m.poster_url)}
															alt=""
															fill
															sizes="44px"
															className="object-cover"
															unoptimized={isTmdbCdnUrl(m.poster_url)}
															crossOrigin={tmdbCrossOrigin(m.poster_url)}
														/>
													) : null}
												</div>
												<div className="min-w-0 flex-1">
													<p className="line-clamp-2 font-medium leading-snug">
														{m.title}
													</p>
													{m.year ? (
														<p className="text-muted-foreground text-xs tabular-nums leading-snug">
															{m.year}
														</p>
													) : null}
												</div>
											</button>
										</li>
									))}
								</ul>
							</div>
						</div>
					) : null}
				</div>
			) : null}

			{posterUrl ? <QuickLogPosterStack posterUrl={posterUrl} /> : null}

			<h2
				id="quick-log-title"
				className="mb-6 text-balance text-center font-semibold text-foreground text-xl sm:text-2xl"
			>
				{heading}
			</h2>

			{tvId != null ? (
				<TvLogScopePicker
					tvId={tvId}
					logScope={logScope}
					seasonNumber={seasonNumber}
					episodeNumber={episodeNumber}
					onScopeChange={setLogScope}
					onSeasonChange={setSeasonNumber}
					onEpisodeChange={setEpisodeNumber}
					popoverPositionerClassName={modalPopoverPositioner}
				/>
			) : null}

			<div className="mb-3 rounded-[1.75rem] bg-background p-3">
				<LogRatingHeroSlider
					sweepAtEnds
					value={clampLogRatingDisplay(ratingDisplay)}
					onChange={(next) => {
						setRatingDisplay(next);
						setIncludeRating(true);
						if (derivedRating != null) setRatingManuallyEdited(true);
					}}
					averageRating={averageRating}
				/>
				<QuickLogRatingMetaRow
					rowRef={metaRowRef}
					className="mt-5"
					watchedDate={watchedDate}
					onWatchedDateChange={setWatchedDate}
					venue={watchVenue}
					onVenueChange={setWatchVenue}
					showVenue={tvId == null}
					liked={liked}
					onToggleLiked={() => setLiked((v) => !v)}
					// Favorites are title-level — hide re-add when already on the list during rewatch.
					showFavorite={!(titleAlreadyFavorited && rewatch && !isEditMode)}
					popoverPositionerClassName={modalPopoverPositioner}
				/>
			</div>
			{scoreCaption ? (
				<p className="mb-3 text-center text-muted-foreground text-sm">
					{scoreCaption}
				</p>
			) : null}

			<LogAdvancedRating
				className="mt-5 mb-6"
				ratings={categoryRatings}
				onRatingsChange={setCategoryRatings}
				overallDisplay={includeRating ? ratingDisplay : null}
				onUseAverage={(display) => {
					setRatingDisplay(display);
					setIncludeRating(true);
					if (derivedRating != null) setRatingManuallyEdited(true);
				}}
			/>

			<div className="mb-6 space-y-5">
				<div className="flex justify-center">
					<SegmentedPillToolbar
						layoutId="quick-log-screening-pill"
						aria-label="First watch or rewatch"
						value={rewatch ? "rewatch" : "first"}
						onChange={(next) => setRewatch(next === "rewatch")}
						options={[
							{ id: "first", label: "First watch" },
							{ id: "rewatch", label: "Rewatch" },
						]}
					/>
				</div>
				<fieldset className="mx-auto mb-0 flex flex-col items-center space-y-2 border-0 p-0 text-sm">
					<legend className="text-center text-muted-foreground text-xs">
						Who can see this
					</legend>
					<VisibilitySelect
						id="log-visibility"
						variant="pills"
						value={visibility}
						onChange={(next) => {
							setVisibility(next);
							setVisibilityTouched(true);
						}}
					/>
				</fieldset>
			</div>
		</>
	);

	const quickLogFooter = (variant: "modal" | "inline") => (
		<footer
			className={cn(
				"flex items-center justify-between gap-3",
				variant === "modal" &&
					"absolute inset-x-3 bottom-3 z-20 md:inset-x-4 md:bottom-4",
				variant === "inline" && "mt-8 px-1",
			)}
		>
			{!isEditMode ? (
				<DetailMotionButtonWrap>
					<Button
						type="button"
						variant="ghost"
						size="pill"
						className={cn(
							"h-auto min-h-10 min-w-[5.5rem] border-transparent bg-background py-2.5 text-muted-foreground",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						)}
						disabled={!canSubmit || saving}
						onClick={(event) => {
							const source = event.currentTarget;
							void persist({ skipDetails: true }).then((finish) =>
								finishWithWave(finish, source),
							);
						}}
					>
						Skip
					</Button>
				</DetailMotionButtonWrap>
			) : (
				<DetailMotionButtonWrap>
					<Button
						type="button"
						variant="ghost"
						size="pill"
						className={cn(
							"h-auto min-h-10 min-w-[5.5rem] border-transparent bg-background py-2.5 font-medium text-destructive",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						)}
						disabled={saving || removing}
						onClick={() => setRemoveConfirmOpen(true)}
					>
						{removing ? (
							<Loader2 className="size-3.5 animate-spin" aria-hidden />
						) : null}
						Remove
					</Button>
				</DetailMotionButtonWrap>
			)}
			<DetailMotionButtonWrap>
				<Button
					type="button"
					variant="default"
					size="pill"
					className="hover:!bg-foreground hover:!text-background h-auto min-h-10 min-w-[8.5rem] bg-foreground px-5 py-2.5 text-background text-base [@media(hover:hover)]:hover:bg-foreground [@media(hover:hover)]:hover:text-background"
					disabled={!canSubmit || saving || removing}
					onClick={(event) => {
						const source = event.currentTarget;
						void persist({ skipDetails: false }).then((finish) =>
							finishWithWave(finish, source),
						);
					}}
				>
					{saving ? (
						<Loader2 className="size-3.5 animate-spin" aria-hidden />
					) : null}
					{primaryLabel}
				</Button>
			</DetailMotionButtonWrap>
		</footer>
	);

	const removeConfirmDialog = removeConfirmOpen ? (
		<QuickLogRemoveConfirmDialog
			open
			titleLabel={movieTitle.trim() || "this title"}
			removing={removing}
			aboveAppModal={raiseAboveModal}
			onCancel={() => setRemoveConfirmOpen(false)}
			onConfirm={() => void confirmRemoveFromWatched()}
		/>
	) : null;

	const quickLogPanelBody = celebration ? (
		<QuickLogCelebrationStrip
			logId={celebration.logId}
			title={celebration.title}
			ratingStored={celebration.ratingStored}
			showCategoryPanel={!celebration.categoriesRated}
			canWriteReview={celebration.movieId != null}
			onWriteReview={handleCelebrationWriteReview}
			onDismiss={handleCelebrationDismiss}
			onApplyCategorySuggestion={(display) =>
				void handleCelebrationApplySuggestion(display)
			}
		/>
	) : (
		quickLogFormFields
	);

	if (isMobileVaul) {
		return (
			<>
				<DetailVaulSheet
					open={showSheet}
					onOpenChange={(next) => {
						if (!next) handleClose();
					}}
					appStack
					aboveAppModal={raiseAboveModal}
					title={heading}
					description="Log a film or TV show to your diary"
				>
					{args ? (
						<div className="relative isolate flex min-h-0 w-full flex-1 flex-col">
							<DetailDrawerScrollBody scrollRef={scrollRef}>
								<div className="mx-auto w-full max-w-xl pt-2 pb-10">
									{quickLogPanelBody}
									{celebration ? null : quickLogFooter("inline")}
								</div>
							</DetailDrawerScrollBody>
							<SheetScrollScrims
								showHeaderFade={showHeaderFade}
								showFooterFade={showFooterFade}
								footerTone="filmography"
							/>
						</div>
					) : null}
				</DetailVaulSheet>
				{removeConfirmDialog}
			</>
		);
	}

	const desktopQuickLogSheet = (
		<AnimatePresence mode="wait">
			{showSheet && args ? (
				<motion.div
					key="quick-log-sheet"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.18 }}
					className={cn(
						"modal-overlay-scrim fixed inset-0 grid place-items-end bg-absolute-black/82 backdrop-blur-sm md:place-items-center",
						raiseAboveModal ? "z-[255]" : "z-50",
					)}
					onClick={handleClose}
				>
					<motion.div
						key="quick-log-panel"
						role="dialog"
						aria-modal="true"
						aria-labelledby="quick-log-title"
						layout
						layoutRoot
						initial={{ y: 32, opacity: 0, scale: 0.98 }}
						animate={{ y: 0, opacity: 1, scale: 1 }}
						exit={{ y: 16, opacity: 0, scale: 0.98 }}
						transition={{ duration: 0.18, ease: [0.165, 0.84, 0.44, 1] }}
						onClick={(e) => e.stopPropagation()}
						className="relative flex max-h-[min(92svh,720px)] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] bg-card px-6 pt-6 pb-0 shadow-2xl md:rounded-[2rem] md:px-8 md:pt-10"
					>
						<div className="mb-4 flex justify-end">
							<Button
								variant="ghost"
								size="icon-pill"
								onClick={handleClose}
								aria-label="Close"
								className="text-muted-foreground"
							>
								<X className="size-4" />
							</Button>
						</div>

						<div className="relative">
							<div ref={scrollRef} className={MODAL_SHEET_SCROLL_CLASS}>
								{quickLogPanelBody}
							</div>
							<ModalSheetScrollScrims
								showHeaderFade={showHeaderFade}
								showFooterFade={showFooterFade}
							/>
						</div>

						{celebration ? null : quickLogFooter("modal")}
					</motion.div>
				</motion.div>
			) : null}
		</AnimatePresence>
	);

	return (
		<>
			{raiseAboveModal && typeof document !== "undefined"
				? createPortal(desktopQuickLogSheet, document.body)
				: desktopQuickLogSheet}
			{removeConfirmDialog}
		</>
	);
}
