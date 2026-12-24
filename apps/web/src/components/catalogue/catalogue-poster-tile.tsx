"use client";

import {
	RADIAL_TOOLKIT_TOUCH_SURFACE_CLASSNAME,
	type RadialToolkitItem,
	useRadialToolkitAnchor,
} from "@still/ui/components/radial-toolkit";
import IconBellFilled from "@still/ui/icons/bell-filled";
import IconClockRotateClockwise from "@still/ui/icons/clock-rotate-clockwise";
import IconLinkFill from "@still/ui/icons/link-fill";
import IconListPlay from "@still/ui/icons/list-play";
import IconOpenExternalFill from "@still/ui/icons/open-external-fill";
import IconPen2Fill from "@still/ui/icons/pen-2-fill";
import IconPlayRotateAnticlockwise from "@still/ui/icons/play-rotate-anticlockwise";
import IconTicketFilled from "@still/ui/icons/ticket-filled";
import IconTrashXmarkFill from "@still/ui/icons/trash-xmark-fill";
import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useAddToListRadial } from "@/components/catalogue/use-add-to-list-radial";
import {
	ListingHeroTileTransition,
	useListingHeroTileAnchor,
} from "@/components/detail/listing-hero-view-transition";
import type { DiaryLogRow } from "@/components/diary/diary-entry";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { NsfwArt, useNsfwSafeArtUrl } from "@/components/media/nsfw-art";
import {
	MoviePoster,
	type MoviePosterHoverEffect,
} from "@/components/movie/movie-poster";
import { SenseRadialToolkit } from "@/components/ui/sense-radial-toolkit";
import { WatchlistAlertPreviewDialog } from "@/components/watchlist/watchlist-alert-preview-dialog";
import { authClient } from "@/lib/auth-client";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import {
	buildCatalogueRadialItemSpecs,
	type CatalogueRadialSurface,
	isCatalogueRadialGatedAction,
} from "@/lib/catalogue-radial-items";
import { diaryLogToQuickLogOpenPayload } from "@/lib/diary-open-log";
import {
	LISTING_HERO_TRANSITION_TYPES,
	setPendingListingHero,
} from "@/lib/listing-hero-transition";
import {
	formatStoredLogRatingDisplay,
	isTopStoredLogRating,
} from "@/lib/log-rating";
import type { MyTvLog } from "@/lib/my-tv-log";
import { announceSavedFlight } from "@/lib/saved-flight";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";
import {
	deleteWatchlistItem,
	deleteWatchlistTvItem,
	fetchMyLogsForMovie,
	fetchMyLogsForTv,
	fetchWatchlistCheck,
	fetchWatchlistCheckTv,
	patchWatchlistAlert,
	postWatchlistAdd,
	type WatchlistAlertPreview,
} from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";
import { countTvLogsInScope } from "@/lib/tv-log-scope-prior";
import { showWatchlistRemovedToast } from "@/lib/watchlist-removed-toast";
import { watchlistAlertOnToastCopy } from "@/lib/watchlist-streaming-display";
import {
	type WatchlistReasonKind,
	type WatchlistTileAction,
	watchlistTileActionForRadialId,
	watchlistTileActionProps,
} from "@/lib/watchlist-tile-analytics";

export type CataloguePosterTileProps = {
	surface: CatalogueRadialSurface;
	listingKind: "movie" | "tv";
	tmdbId: number;
	title: string;
	posterUrl: string | null;
	/** The poster may be explicit, so it is blurred unless that setting is off. */
	nsfw?: boolean;
	priority?: boolean;
	className?: string;
	frameClassName?: string;
	hoverEffect?: MoviePosterHoverEffect;
	/** Drawer grids keep hover lift under scroll scrims (`z-30`). */
	hoverStacking?: "catalogue" | "sheet";
	posterCaption?: string | null;
	posterCaptionSubline?: string | null;
	/** Watchlist — TMDb logo beside a “Now on …” scrim. */
	watchlistStreamingLogoUrl?: string | null;
	/** Under-frame title (search / filmography) — shown even when art is missing. */
	showTitle?: boolean;
	titleLines?: 1 | 2;
	titleClassName?: string;
	/** Diary film tile — row used for Edit log. */
	diaryRow?: DiaryLogRow;
	/** Diary TV group — latest log for Edit (first row in group). */
	diaryTvLogs?: DiaryLogRow[];
	/** Optional child instead of default `MoviePoster` (e.g. diary TV flip button face). */
	children?: ReactNode;
	onActionComplete?: () => void;
	/** Taste rails — forever-hide this suggestion and swap in a replacement. */
	onNotInterested?: (tmdbId: number) => void | Promise<void>;
	/** Watchlist — patron already enabled the streaming alert for this title. */
	watchlistStreamingAlert?: boolean;
	/** Watchlist — `undefined` (unknown) hides the alert slot, like `true`. */
	watchlistIsStreaming?: boolean;
	/** Watchlist — patron's chosen watch region, named in the alert toast. */
	watchlistStreamingRegion?: string | null;
	/**
	 * Lobby `?order=` — sent as `mode` on `watchlist.tile_action`. Presence
	 * turns tracking on (watchlist grid and Continue watching tiles alike).
	 */
	watchlistMode?: string;
	/** Watch tonight reason bucket — the only reason value analytics may send. */
	watchlistReasonKind?: WatchlistReasonKind | null;
};

function detailHref(listingKind: "movie" | "tv", tmdbId: number): string {
	return listingKind === "tv" ? `/tv/${tmdbId}` : `/movies/${tmdbId}`;
}

/**
 * Catalogue lobby poster with list-style radial toolkit (RMB hold → aim → release).
 * Left click on the inner poster/link is unchanged.
 */
export function CataloguePosterTile({
	surface,
	listingKind,
	tmdbId,
	title,
	posterUrl,
	nsfw = false,
	priority = false,
	className,
	frameClassName,
	hoverEffect = "elevation",
	hoverStacking = "catalogue",
	posterCaption,
	posterCaptionSubline,
	watchlistStreamingLogoUrl,
	showTitle = false,
	titleLines = 2,
	titleClassName,
	diaryRow,
	diaryTvLogs,
	children,
	onActionComplete,
	onNotInterested,
	watchlistStreamingAlert,
	watchlistIsStreaming,
	watchlistStreamingRegion,
	watchlistMode,
	watchlistReasonKind,
}: CataloguePosterTileProps) {
	const isHomeLikeSurface =
		surface === "home" || surface === "taste-rail" || surface === "drawer";
	const router = useRouter();
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const safeArtUrl = useNsfwSafeArtUrl(posterUrl, nsfw);
	const openQuickLog = useQuickLog((s) => s.open);

	const {
		open,
		anchor,
		onContextMenu,
		onPointerDown,
		onKeyDown,
		onOpenChange,
	} = useRadialToolkitAnchor();

	const [inWatchlist, setInWatchlist] = useState(false);
	const [priorLogCount, setPriorLogCount] = useState(0);
	/** TV radial quick log — full rows for scope-aware rewatch in the sheet. */
	const [priorTvLogs, setPriorTvLogs] = useState<MyTvLog[]>([]);
	const [watchlistBusy, setWatchlistBusy] = useState(false);
	/** Optimistic streaming-alert state — rolled back when the PATCH fails. */
	const [alertOn, setAlertOn] = useState(Boolean(watchlistStreamingAlert));
	/** Non-null opens the free-patron Attuned preview (plan gate hit, nothing saved). */
	const [alertPreview, setAlertPreview] =
		useState<WatchlistAlertPreview | null>(null);
	/** Blocks duplicate PATCHes while one is in flight. */
	const [alertBusy, setAlertBusy] = useState(false);

	// Re-sync when the lobby refreshes the seed (e.g. after `router.refresh()`).
	useEffect(() => {
		setAlertOn(Boolean(watchlistStreamingAlert));
	}, [watchlistStreamingAlert]);

	const isMovie = listingKind === "movie";
	const href = detailHref(listingKind, tmdbId);
	/** Follows the optimistic toggle so the mark appears/clears with the toast. */
	const showAlertMark = surface === "watchlist" && alertOn;

	const editRow = useMemo(() => {
		if (diaryRow) return diaryRow;
		if (diaryTvLogs?.length) return diaryTvLogs[0];
		return null;
	}, [diaryRow, diaryTvLogs]);

	const canEditLog = Boolean(editRow && (editRow.movie ?? editRow.tv));

	const addToList = useAddToListRadial({
		listingKind,
		tmdbId,
		title,
		posterUrl,
	});

	/** Home / watchlist — hydrate diary + (home only) watchlist when radial opens. */
	useEffect(() => {
		if (!open || !signedIn) return;
		if (!isHomeLikeSurface && surface !== "watchlist") return;
		let cancelled = false;
		(async () => {
			const logRes = isMovie
				? await fetchMyLogsForMovie(tmdbId)
				: await fetchMyLogsForTv(tmdbId);
			if (cancelled) return;
			const logRows = Array.isArray(logRes.data) ? logRes.data : [];
			if (isMovie) {
				setPriorTvLogs([]);
				setPriorLogCount(logRows.length);
			} else {
				const tvLogs = logRows as MyTvLog[];
				setPriorTvLogs(tvLogs);
				setPriorLogCount(countTvLogsInScope(tvLogs, { logScope: "show" }));
			}

			if (!isHomeLikeSurface) return;
			const wlRes = isMovie
				? await fetchWatchlistCheck(tmdbId)
				: await fetchWatchlistCheckTv(tmdbId);
			if (cancelled) return;
			const wlPayload = wlRes.data as { inWatchlist?: boolean } | null;
			setInWatchlist(Boolean(wlPayload?.inWatchlist));
		})();
		return () => {
			cancelled = true;
		};
	}, [open, isHomeLikeSurface, surface, signedIn, isMovie, tmdbId]);

	const notifySignIn = useCallback(() => {
		openGuestAccountDialog();
	}, []);

	const handleCopyLink = useCallback(async () => {
		const url =
			typeof window !== "undefined" ? `${window.location.origin}${href}` : href;
		try {
			await navigator.clipboard.writeText(url);
			toast.success("Link copied", { icon: "link" });
			onOpenChange(false);
		} catch {
			toast.error("Couldn't copy link");
		}
	}, [href, onOpenChange]);

	/**
	 * Home catalogue is TMDB-backed — logging or watchlist toggles do not change the grid.
	 * `router.refresh()` there re-synced `seedMovies` and re-ran poster entrance stagger.
	 */
	const refreshAfterMutation = useCallback(() => {
		onActionComplete?.();
		if (isHomeLikeSurface) return;
		router.refresh();
	}, [isHomeLikeSurface, onActionComplete, router]);

	const handleQuickLog = useCallback(() => {
		onOpenChange(false);
		const onSuccess =
			isHomeLikeSurface || surface === "watchlist"
				? () => onActionComplete?.()
				: () => refreshAfterMutation();
		const logArgs = {
			movieTitle: title,
			posterUrl: posterUrl ?? undefined,
			priorLogCount,
			rewatch: priorLogCount > 0,
			onSuccess,
		};
		if (isMovie) {
			openQuickLog({ ...logArgs, movieId: tmdbId });
		} else {
			openQuickLog({
				...logArgs,
				tvId: tmdbId,
				logScope: "show",
				priorTvLogs,
			});
		}
	}, [
		isHomeLikeSurface,
		isMovie,
		onActionComplete,
		onOpenChange,
		openQuickLog,
		posterUrl,
		priorLogCount,
		priorTvLogs,
		refreshAfterMutation,
		surface,
		title,
		tmdbId,
	]);

	const handleEditLog = useCallback(() => {
		if (!editRow) return;
		onOpenChange(false);
		const payload = diaryLogToQuickLogOpenPayload(
			editRow,
			refreshAfterMutation,
		);
		if (payload) openQuickLog(payload);
	}, [editRow, onOpenChange, openQuickLog, refreshAfterMutation]);

	const toggleWatchlist = useCallback(
		async function run() {
			if (watchlistBusy) return;
			setWatchlistBusy(true);
			// Taste rail only removes tiles on add — not on remove-from-watchlist.
			const wasInWatchlist = inWatchlist;
			try {
				if (inWatchlist) {
					const result = isMovie
						? await deleteWatchlistItem(tmdbId)
						: await deleteWatchlistTvItem(tmdbId);
					if (!result.ok) {
						toast.failed("Couldn't remove from watchlist", () => run());
						return;
					}
					showWatchlistRemovedToast({
						media: isMovie ? { movieId: tmdbId } : { tvId: tmdbId },
						title,
						posterUrl: safeArtUrl,
						onRestored: () => {
							setInWatchlist(true);
							if (surface !== "home") refreshAfterMutation();
						},
					});
					setInWatchlist(false);
				} else {
					const result = await postWatchlistAdd(
						isMovie ? { movieId: tmdbId } : { tvId: tmdbId },
					);
					if (!result.ok) {
						toast.failed("Couldn't add to watchlist", () => run());
						return;
					}
					toast.success("Added to your watchlist", {
						art: { title, posterUrl: safeArtUrl },
						icon: "bookmark",
					});
					setInWatchlist(true);
					announceSavedFlight({ imageUrl: safeArtUrl });
				}
				onOpenChange(false);
				if (surface === "taste-rail") {
					if (!wasInWatchlist) onActionComplete?.();
				} else if (surface !== "home") {
					refreshAfterMutation();
				}
			} catch {
				toast.failed("Couldn't update watchlist", () => run());
			} finally {
				setWatchlistBusy(false);
			}
		},
		[
			inWatchlist,
			isMovie,
			onActionComplete,
			onOpenChange,
			refreshAfterMutation,
			safeArtUrl,
			surface,
			title,
			tmdbId,
			watchlistBusy,
		],
	);

	const removeFromWatchlist = useCallback(
		async function run() {
			if (watchlistBusy) return;
			setWatchlistBusy(true);
			try {
				const result = isMovie
					? await deleteWatchlistItem(tmdbId)
					: await deleteWatchlistTvItem(tmdbId);
				if (!result.ok) {
					toast.failed("Couldn't remove from watchlist", () => run());
					return;
				}
				showWatchlistRemovedToast({
					media: isMovie ? { movieId: tmdbId } : { tvId: tmdbId },
					title,
					posterUrl: safeArtUrl,
					onRestored: refreshAfterMutation,
				});
				onOpenChange(false);
				refreshAfterMutation();
			} catch {
				toast.failed("Couldn't remove from watchlist", () => run());
			} finally {
				setWatchlistBusy(false);
			}
		},
		[
			isMovie,
			onOpenChange,
			refreshAfterMutation,
			safeArtUrl,
			title,
			tmdbId,
			watchlistBusy,
		],
	);

	const itemSpecs = useMemo(
		() =>
			buildCatalogueRadialItemSpecs({
				surface,
				listingKind,
				signedIn,
				canEditLog,
				hasPriorLog: priorLogCount > 0,
				inWatchlist,
				streamingAlert: alertOn,
				isStreaming: watchlistIsStreaming,
			}),
		[
			surface,
			listingKind,
			signedIn,
			canEditLog,
			inWatchlist,
			priorLogCount,
			alertOn,
			watchlistIsStreaming,
		],
	);

	const toggleStreamingAlert = useCallback(
		async function run() {
			onOpenChange(false);
			if (alertBusy) return;
			setAlertBusy(true);
			const next = !alertOn;
			setAlertOn(next); // optimistic
			await patchWatchlistAlert({ listingKind, tmdbId, enabled: next }).then(
				(result) => {
					setAlertBusy(false);
					if (result.ok) {
						toast.success(
							next
								? watchlistAlertOnToastCopy(watchlistStreamingRegion)
								: "Streaming alert off",
						);
						trackSenseProductEvent(
							"watchlist.tile_action",
							watchlistTileActionProps({
								mode: watchlistMode,
								action: next ? "alert_on" : "alert_off",
								reasonKind: watchlistReasonKind,
							}),
						);
						return;
					}
					setAlertOn(!next); // roll back
					// Plan gate: show the Attuned preview instead of an error toast.
					if (result.planRequired) setAlertPreview(result.preview);
					else if (result.needsRegion)
						toast.error("Set your streaming region first");
					else toast.failed("Couldn't update the alert", () => run());
				},
			);
		},
		[
			alertBusy,
			alertOn,
			listingKind,
			onOpenChange,
			tmdbId,
			watchlistMode,
			watchlistReasonKind,
			watchlistStreamingRegion,
		],
	);

	/** One `watchlist.tile_action` per action — only when a tracking mode is set. */
	const trackTileAction = useCallback(
		(action: WatchlistTileAction) => {
			if (watchlistMode == null) return;
			trackSenseProductEvent(
				"watchlist.tile_action",
				watchlistTileActionProps({
					mode: watchlistMode,
					action,
					reasonKind: watchlistReasonKind,
				}),
			);
		},
		[watchlistMode, watchlistReasonKind],
	);

	/**
	 * Plain left-click on the poster link counts as `open` (once per click).
	 * A passive native listener observes the inner `<Link>` click — analytics
	 * only, so the shell doesn't become a (keyboard-less) click target.
	 */
	const shellRef = useRef<HTMLFieldSetElement>(null);
	useEffect(() => {
		const shell = shellRef.current;
		if (!shell || watchlistMode == null) return;
		const onClick = (event: MouseEvent) => {
			if (event.button !== 0) return;
			if (!(event.target instanceof Element) || !event.target.closest("a"))
				return;
			trackTileAction("open");
		};
		shell.addEventListener("click", onClick);
		return () => shell.removeEventListener("click", onClick);
	}, [trackTileAction, watchlistMode]);

	/** This tile instance — a lobby can show the same title twice (rail + grid). */
	const heroTileId = useId();
	// Drawers sit over a detail page whose card holds the open title's name.
	const heroCanReceiveReturn = surface !== "drawer";
	useListingHeroTileAnchor(
		listingKind,
		tmdbId,
		heroTileId,
		shellRef,
		heroCanReceiveReturn,
	);
	/** Marks this tile as the clicked title for the poster → hero view transition. */
	const markHeroTransition = useCallback(() => {
		setPendingListingHero({
			kind: listingKind,
			id: tmdbId,
			href,
			posterUrl,
			tileId: heroTileId,
		});
	}, [heroTileId, href, listingKind, posterUrl, tmdbId]);

	// Native bubble listener on the shell runs before React's root `<Link>`
	// handler starts the navigation, so the name is committed in time.
	useEffect(() => {
		const shell = shellRef.current;
		if (!shell) return;
		const onClick = (event: MouseEvent) => {
			if (event.button !== 0 || event.metaKey || event.ctrlKey) return;
			if (event.shiftKey || event.altKey) return;
			if (!(event.target instanceof Element) || !event.target.closest("a"))
				return;
			markHeroTransition();
		};
		shell.addEventListener("click", onClick);
		return () => shell.removeEventListener("click", onClick);
	}, [markHeroTransition]);

	const closeAlertPreview = useCallback(() => setAlertPreview(null), []);
	const previewTappedTitle = useMemo(
		() => ({ listingKind, tmdbId, title, posterUrl }),
		[listingKind, tmdbId, title, posterUrl],
	);

	const radialItems = useMemo((): RadialToolkitItem[] => {
		const handlers: Record<string, () => void> = {
			open: () => {
				onOpenChange(false);
				markHeroTransition();
				router.push(href);
			},
			copy: () => void handleCopyLink(),
			"quick-log": handleQuickLog,
			"edit-log": handleEditLog,
			watchlist: () => void toggleWatchlist(),
			"add-to-list": () => {
				onOpenChange(false);
				void addToList.openPicker();
			},
			"remove-watchlist": () => void removeFromWatchlist(),
			"streaming-alert": toggleStreamingAlert,
			"not-interested": () => {
				if (!onNotInterested) return;
				onOpenChange(false);
				void onNotInterested(tmdbId);
			},
		};

		const hasPriorLog = priorLogCount > 0;
		const icons: Record<string, ReactNode> = {
			open: <IconOpenExternalFill className="opacity-90" aria-hidden />,
			copy: <IconLinkFill className="opacity-90" aria-hidden />,
			"quick-log": hasPriorLog ? (
				<IconPlayRotateAnticlockwise className="opacity-90" aria-hidden />
			) : (
				<IconTicketFilled className="opacity-90" aria-hidden />
			),
			"edit-log": <IconPen2Fill className="opacity-90" aria-hidden />,
			watchlist: inWatchlist ? (
				<IconTrashXmarkFill className="opacity-90" aria-hidden />
			) : (
				<IconClockRotateClockwise className="opacity-90" aria-hidden />
			),
			"add-to-list": <IconListPlay className="opacity-90" aria-hidden />,
			"streaming-alert": <IconBellFilled className="opacity-90" aria-hidden />,
			"remove-watchlist": (
				<IconTrashXmarkFill className="opacity-90" aria-hidden />
			),
			"not-interested": (
				<IconTrashXmarkFill className="opacity-90" aria-hidden />
			),
		};

		return itemSpecs.map((spec) => ({
			id: spec.id,
			label: spec.label,
			shortcut: spec.shortcut,
			variant: spec.variant,
			disabled:
				(watchlistBusy &&
					(spec.id === "watchlist" || spec.id === "remove-watchlist")) ||
				(alertBusy && spec.id === "streaming-alert"),
			icon: icons[spec.id] ?? null,
			onSelect: () => {
				if (!signedIn && isCatalogueRadialGatedAction(spec.id)) {
					notifySignIn();
					onOpenChange(false);
					return;
				}
				const tracked = watchlistTileActionForRadialId(spec.id);
				if (tracked) trackTileAction(tracked);
				handlers[spec.id]?.();
			},
		}));
	}, [
		addToList,
		alertBusy,
		markHeroTransition,
		handleCopyLink,
		handleEditLog,
		handleQuickLog,
		href,
		inWatchlist,
		itemSpecs,
		priorLogCount,
		notifySignIn,
		onNotInterested,
		onOpenChange,
		removeFromWatchlist,
		router,
		signedIn,
		toggleStreamingAlert,
		toggleWatchlist,
		tmdbId,
		trackTileAction,
		watchlistBusy,
	]);

	// Films keep the score on the poster. A favorite adds a heart, even with no score.
	const diaryFilm = surface === "diary" && listingKind === "movie" && diaryRow;
	const diaryRatingCaption = diaryFilm
		? formatStoredLogRatingDisplay(diaryRow.log.rating)
		: null;
	const diaryFavorite = Boolean(diaryFilm && diaryRow.log.liked);
	const resolvedPosterCaption = posterCaption ?? diaryRatingCaption;
	const diaryCaptionSuffix = [
		diaryRatingCaption ? `rated ${diaryRatingCaption}` : null,
		diaryFavorite ? "favorite" : null,
	]
		.filter(Boolean)
		.join(", ");

	return (
		<>
			{/* Radial anchor shell — same RMB contract as `ListLobbyPoster` (pointer on wrapper, not inner Link). */}
			<fieldset
				className={cn(
					hoverEffect === "elevation"
						? cataloguePosterHoverShellClassName(hoverStacking)
						: null,
					RADIAL_TOOLKIT_TOUCH_SURFACE_CLASSNAME,
					"border-0 p-0",
					className,
				)}
				ref={shellRef}
				onContextMenu={onContextMenu}
				onPointerDown={onPointerDown}
				onKeyDown={onKeyDown}
			>
				<NsfwArt
					isNsfw={nsfw && posterUrl != null}
					showTitle={!showTitle}
					title={title}
				>
					<ListingHeroTileTransition
						kind={listingKind}
						id={tmdbId}
						tileId={heroTileId}
						canReceiveReturn={heroCanReceiveReturn}
					>
						{children ?? (
							<MoviePoster
								radialMenuTrigger
								avatarGroupItem={false}
								className="min-w-0"
								frameClassName={frameClassName}
								hoverEffect={hoverEffect}
								hoverStacking={hoverStacking}
								listingKind={listingKind}
								movieId={tmdbId}
								posterCaption={resolvedPosterCaption}
								posterCaptionFavorite={diaryFavorite}
								foil={Boolean(
									diaryFilm && isTopStoredLogRating(diaryRow.log.rating),
								)}
								posterCaptionLogoUrl={watchlistStreamingLogoUrl}
								posterCaptionSubline={posterCaptionSubline}
								posterScrim={
									surface === "watchlist" || diaryRatingCaption || diaryFavorite
										? "sampled"
										: "black"
								}
								posterBadge={
									showAlertMark ? (
										<span
											aria-hidden
											className="grid size-7 place-items-center rounded-full bg-background/80 text-foreground"
										>
											<IconBellFilled className="size-3.5" aria-hidden />
										</span>
									) : null
								}
								accessibleLabelSuffix={
									showAlertMark
										? ", streaming alert on"
										: diaryCaptionSuffix
											? `, ${diaryCaptionSuffix}`
											: undefined
								}
								posterUrl={posterUrl}
								linkTransitionTypes={LISTING_HERO_TRANSITION_TYPES}
								priority={priority}
								showTitle={showTitle}
								titleLines={titleLines}
								titleClassName={titleClassName}
								title={title}
							/>
						)}
					</ListingHeroTileTransition>
				</NsfwArt>
			</fieldset>

			<SenseRadialToolkit
				open={open}
				anchor={anchor}
				onOpenChange={onOpenChange}
				items={radialItems}
				title={`Actions for ${title}`}
			/>

			{isMovie ? addToList.pickerHost : null}

			{surface === "watchlist" ? (
				<WatchlistAlertPreviewDialog
					preview={alertPreview}
					onClose={closeAlertPreview}
					tappedTitle={previewTappedTitle}
					region={watchlistStreamingRegion}
				/>
			) : null}
		</>
	);
}
