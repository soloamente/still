"use client";

import {
	IconSearchDialogMagnifier,
	IconSearchDialogXmark,
} from "@still/ui/icons/search-dialog-glyphs";
import { cn } from "@still/ui/lib/utils";
import { BorderBeam } from "border-beam";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import type { FormEvent, MouseEvent } from "react";
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal, flushSync } from "react-dom";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { SearchDialogArtists } from "@/components/home/search-dialog-artists";
import { SearchDialogEmptyState } from "@/components/home/search-dialog-empty-state";
import { SearchDialogFooter } from "@/components/home/search-dialog-footer";
import { SearchDialogGenreRail } from "@/components/home/search-dialog-genre-rail";
import { SearchDialogListResults } from "@/components/home/search-dialog-list-results";
import { SearchDialogMediaChip } from "@/components/home/search-dialog-media-chip";
import { SearchDialogMusic } from "@/components/home/search-dialog-music";
import {
	SearchDialogPeopleRail,
	type SearchDialogPeopleRailItem,
} from "@/components/home/search-dialog-people-rail";
import { SearchDialogPeopleTab } from "@/components/home/search-dialog-people-tab";
import {
	PeopleBrowseWall,
	PeopleWallSkeleton,
} from "@/components/home/search-dialog-people-wall";
import { SearchDialogPosterGrid } from "@/components/home/search-dialog-poster-grid";
import { SearchDialogPosterRail } from "@/components/home/search-dialog-poster-rail";
import { SearchDialogRecentSearches } from "@/components/home/search-dialog-recent-searches";
import { SearchDialogListSkeleton } from "@/components/home/search-dialog-result-skeletons";
import { SearchDialogSelectedStudioTile } from "@/components/home/search-dialog-selected-studio";
import {
	SearchDialogShowGrid,
	SearchDialogShowRail,
} from "@/components/home/search-dialog-show-tiles";
import { SearchDialogStreamingRail } from "@/components/home/search-dialog-streaming-rail";
import { SearchDialogStudioRail } from "@/components/home/search-dialog-studio-rail";
import { SearchTagPill } from "@/components/home/search-tag-pill";
import { SearchTokenField } from "@/components/home/search-token-field";
import { useShowsAdultContent } from "@/components/media/nsfw-art";
import { LogPlayingRow } from "@/components/music/log-playing";
import {
	appThemeSearchBorderBeamColor,
	DEFAULT_APP_THEME_CLASS,
	isAppThemeLight,
	resolveAppTheme,
} from "@/lib/app-themes";
import {
	clampCatalogSearchPanelLeftFromCenter,
	computeCatalogSearchAnchoredPanelStyle,
	normalizeCatalogSearchAnchorRect,
	useCatalogSearchDialog,
} from "@/lib/catalog-search-dialog-store";
import { CatalogSearchTooltipPortalProvider } from "@/lib/catalog-search-tooltip-portal";
import { isGamesRoute, isMusicRoute } from "@/lib/games-nav";
import { parseHomeBrowseSurface } from "@/lib/home-browse-surface";
import {
	committedCatalogueSearchNeedsTagMetadata,
	committedSearchHasStableStreamingIdToken,
} from "@/lib/home-catalogue-search-load-page";
import {
	buildHomeCatalogueSearchClearHref,
	buildHomeCatalogueSearchCommitHref,
	canCommitCatalogueSearch,
	formatCommittedSearchSummary,
	isHomeCatalogueSearchActive,
	parseHomeCatalogueSearchParam,
	resolveCommitBrowseFromDraft,
} from "@/lib/home-catalogue-search-param";
import { readHomeLobbyPersisted } from "@/lib/home-lobby-persist";
import {
	type RecentSearchEntryV2,
	readHomeSearchRecents,
	recordHomeSearchRecent,
	removeHomeSearchRecent,
	restoreFromHomeSearchRecent,
} from "@/lib/home-search-recent-storage";
import { runInputClearDissolve } from "@/lib/input-clear-dissolve";
import { useArtistSearch } from "@/lib/music/use-artist-search";
import { useMusicSearch } from "@/lib/music/use-music-search";
import { usePopularArtists } from "@/lib/music/use-popular-artists";
import {
	moveSearchDialogEmptyBrowseFocus,
	type SearchDialogEmptyBrowseSection,
} from "@/lib/search-dialog-empty-browse-keyboard";
import {
	searchDialogEmptyStateAction,
	searchDialogEmptyStateCopy,
} from "@/lib/search-dialog-empty-state";
import {
	buildSearchDialogGenreRailItems,
	type SearchDialogGenreRailItem,
} from "@/lib/search-dialog-featured-genres";
import {
	cycleSearchListingKind,
	type SearchDialogListingKind,
	searchDialogCatalogueKind,
} from "@/lib/search-dialog-listing-kind";
import { photosFirst } from "@/lib/search-dialog-person";
import {
	moveSearchDialogResultFocus,
	type SearchDialogResultArrow,
	searchDialogResultArrowFromKey,
	useSearchDialogPosterGridColumnCount,
} from "@/lib/search-dialog-result-keyboard";
import type { SearchDialogResultMode } from "@/lib/search-dialog-results-copy";
import {
	moveSpatialFocus,
	readSpatialItems,
} from "@/lib/search-dialog-spatial-focus";
import { findSearchDialogStreamingProvider } from "@/lib/search-dialog-streaming-providers";
import { findSearchDialogStudio } from "@/lib/search-dialog-studios";
import {
	SEARCH_DIALOG_TAB_PANE_ANIMATE,
	SEARCH_DIALOG_TAB_PANE_TRANSITION,
	searchDialogTabPaneInitial,
} from "@/lib/search-dialog-tab-pane-motion";
import {
	deriveSearchState,
	isAdultTag,
	rankPeopleTabSuggestions,
	rankTagSuggestions,
	type SearchTag,
	searchTagKey,
	studioUsesOwnLogo,
	upsertTag,
} from "@/lib/search-query-tags";
import { recordPersonSearchHit } from "@/lib/still-api-fetch";
import { useCatalogTextSearch } from "@/lib/use-catalog-text-search";
import { useCatalogTmdbLanguage } from "@/lib/use-catalog-tmdb-language";
import { useCatalogueTagSearch } from "@/lib/use-catalogue-tag-search";
import { useFittedPanelHeight } from "@/lib/use-fitted-panel-height";
import { usePeopleTabSearch } from "@/lib/use-people-tab-search";
import { useSearchCompletionNames } from "@/lib/use-search-completion-names";
import {
	type SearchDialogBrowseCategory,
	type SearchDialogBrowsePreviewItem,
	useSearchDialogBrowsePreview,
} from "@/lib/use-search-dialog-browse-preview";
import { useSearchDialogGameStudios } from "@/lib/use-search-dialog-game-studios";
import {
	mergeSearchDialogGenres,
	useSearchDialogGenres,
} from "@/lib/use-search-dialog-genres";
import { useSearchDialogPopularPeople } from "@/lib/use-search-dialog-popular-people";
import { useSearchDialogStreamingProviders } from "@/lib/use-search-dialog-streaming-providers";
import { useSearchDialogStudios } from "@/lib/use-search-dialog-studios";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

/** First TMDb search page is 20 rows; show all so the dialog can scroll when the sheet is short. */
const SEARCH_DIALOG_MAX_RESULTS = 20;

/** Stable id so the sticky pill and global dialog stay associated for a11y. */
const CATALOG_SEARCH_DIALOG_ID = "still-catalog-search-dialog";

function browseCategoryFromSurface(
	surface: ReturnType<typeof parseHomeBrowseSurface>,
): SearchDialogBrowseCategory {
	if (surface === "tv") return "tv";
	return "movies";
}

/** Top + bottom scrims on the nested body well (`bg-background`). */
function SearchDialogBodyScrims({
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
					"pointer-events-none absolute inset-x-0 top-0 z-10 h-12 bg-linear-to-b from-25% from-background via-background/85 to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					showHeaderFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-linear-to-t from-15% from-background/95 via-background/25 to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					showFooterFade ? "opacity-100" : "opacity-0",
				)}
			/>
		</>
	);
}

/**
 * Global catalog search sheet — mounted once in `AppShell`. Opens from the sticky pill,
 * bottom-nav search, or ⌘K / Ctrl+K with the same anchored grow animation.
 */
export function CatalogSearchDialogRoot() {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const searchBodyScrollRef = useRef<HTMLDivElement>(null);
	/** Tooltip portal mount — stays in the native dialog top layer above the sheet panel. */
	const [catalogSearchTooltipPortal, setCatalogSearchTooltipPortal] =
		useState<HTMLDivElement | null>(null);
	const homeTriggerEl = useCatalogSearchDialog((s) => s.homeTriggerEl);
	const navSearchTriggerEl = useCatalogSearchDialog(
		(s) => s.navSearchTriggerEl,
	);
	const openRequestId = useCatalogSearchDialog((s) => s.openRequestId);
	const pendingAnchor = useCatalogSearchDialog((s) => s.pendingAnchor);
	const setShellUi = useCatalogSearchDialog((s) => s.setShellUi);
	/** When set before `beginClose`, `finalizeDialogClose` runs `router.push` after the exit animation. */
	const pendingNavigationRef = useRef<string | null>(null);
	/** One-shot: hydrate dialog draft from `?search=` when opening on `/home` Movies/TV. */
	const hydrateFromUrlOnOpenRef = useRef(false);
	const titleId = useId();
	const registerImperativelyOpen = useCatalogSearchDialog(
		(s) => s.registerImperativelyOpen,
	);
	const registerImperativelyClose = useCatalogSearchDialog(
		(s) => s.registerImperativelyClose,
	);

	/** Committed filter pills + the active typed token (free text after pills). */
	const [searchTags, setSearchTags] = useState<SearchTag[]>([]);
	const [freeText, setFreeText] = useState("");
	const [dialogOpen, setDialogOpen] = useState(false);
	/** When false while `panelLayout` is set, Framer plays **exit** then we call `dialog.close()`. */
	const [panelVisible, setPanelVisible] = useState(false);
	const [recentQueries, setRecentQueries] = useState<RecentSearchEntryV2[]>([]);
	const [browseCategory, setBrowseCategory] =
		useState<SearchDialogBrowseCategory>("movies");
	/** While typing, chooses movies / TV / people search; synced from browse when empty. */
	const [searchListingKind, setSearchListingKind] =
		useState<SearchDialogListingKind>("movie");
	const [panelLayout, setPanelLayout] = useState<{
		top: number;
		left: number;
		width: number;
		maxHeight: number;
		/** Horizontal center of the pill at open — `left` is derived so width grows symmetrically. */
		anchorCenterX: number;
		anchorTop: number;
		anchorWidth: number;
		anchorHeight: number;
	} | null>(null);
	const [portalReady, setPortalReady] = useState(false);
	/** Footer “arrow to select” — roving index on poster grid / people list. */
	const [keyboardResultIndex, setKeyboardResultIndex] = useState<number | null>(
		null,
	);
	const posterGridColumns = useSearchDialogPosterGridColumnCount();

	const reduceMotion = useReducedMotion();
	const softwareGpu = useSoftwareGpuRendering();
	const browseSurface = parseHomeBrowseSurface(searchParams.get("browse"));
	const onGamesRoute = isGamesRoute(pathname ?? "");
	const onMusicRoute = isMusicRoute(pathname ?? "");

	useEffect(() => {
		setPortalReady(true);
	}, []);

	// `showModal()` does not always stop wheel / trackpad scroll from reaching `#main-content`
	// (especially over the transparent dialog chrome). Lock document scroll for the modal lifetime.
	useEffect(() => {
		if (!dialogOpen) return;
		const html = document.documentElement;
		const body = document.body;
		const prevHtmlOverflow = html.style.overflow;
		const prevBodyOverflow = body.style.overflow;
		const prevHtmlPaddingRight = html.style.paddingRight;
		const scrollbarGutter = window.innerWidth - html.clientWidth;
		html.style.overflow = "hidden";
		body.style.overflow = "hidden";
		if (scrollbarGutter > 0) {
			html.style.paddingRight = `${scrollbarGutter}px`;
		}
		return () => {
			html.style.overflow = prevHtmlOverflow;
			body.style.overflow = prevBodyOverflow;
			html.style.paddingRight = prevHtmlPaddingRight;
		};
	}, [dialogOpen]);

	const finalizeDialogClose = useCallback(() => {
		const pending = pendingNavigationRef.current;
		pendingNavigationRef.current = null;
		dialogRef.current?.close();
		setPanelLayout(null);
		setPanelVisible(false);
		setDialogOpen(false);
		setSearchTags([]);
		setFreeText("");
		hydrateFromUrlOnOpenRef.current = false;
		// Return focus to the sticky pill when present so Escape / close does not strand focus.
		requestAnimationFrame(() => homeTriggerEl?.focus());
		if (pending) {
			router.push(pending);
		}
	}, [router, homeTriggerEl]);

	const beginClose = useCallback(() => {
		if (!panelLayout || !panelVisible) return;
		setPanelVisible(false);
	}, [panelLayout, panelVisible]);

	const trimmedDraft = freeText.trim();
	const tagState = deriveSearchState(searchTags);
	const hasMediaTag = searchTags.some((t) => t.kind === "media");
	/** Media pills stay on their catalogue; otherwise Tab can land on People or Games. */
	const effectiveListingKind: SearchDialogListingKind = hasMediaTag
		? tagState.listingKind
		: searchListingKind;
	const isPeopleSearch =
		effectiveListingKind === "people" && tagState.resultMode !== "lists";
	const isShowSearch =
		effectiveListingKind === "tv" && tagState.resultMode !== "lists";
	const isGameSearch =
		effectiveListingKind === "game" && tagState.resultMode !== "lists";
	const isMusicSearch =
		effectiveListingKind === "music" && tagState.resultMode !== "lists";
	const catalogueListingKind = searchDialogCatalogueKind(effectiveListingKind);
	const catalogueResultLabel = isGameSearch
		? "Games"
		: catalogueListingKind === "tv"
			? "Shows"
			: "Movies";
	const catalogueResultNoun = isGameSearch
		? "games"
		: catalogueListingKind === "tv"
			? "TV shows"
			: "films";

	const openDialogFromRect = useCallback(
		(r: DOMRect) => {
			const dialog = dialogRef.current;
			if (!dialog) return;
			const anchor = normalizeCatalogSearchAnchorRect(r);
			const layout = computeCatalogSearchAnchoredPanelStyle(anchor);
			pendingNavigationRef.current = null;
			const committedSearchRaw = searchParams.get("search")?.trim() ?? "";
			const catalogueBrowse = browseSurface === "tv" ? "tv" : "movies";
			const seed = useCatalogSearchDialog.getState().pendingSeed;
			if (seed) {
				useCatalogSearchDialog.setState({ pendingSeed: null });
			}
			const hydrateFromUrl =
				!seed &&
				Boolean(committedSearchRaw) &&
				isHomeCatalogueSearchActive(searchParams, catalogueBrowse);
			hydrateFromUrlOnOpenRef.current = hydrateFromUrl;
			// Paint the anchored panel before `showModal()` so the first frame is not empty.
			flushSync(() => {
				setBrowseCategory(
					seed
						? seed.listingKind === "tv"
							? "tv"
							: "movies"
						: browseCategoryFromSurface(browseSurface),
				);
				if (seed) {
					setSearchTags(seed.tags);
					setFreeText("");
				} else if (!hydrateFromUrl) {
					setSearchTags([]);
					setFreeText("");
				}
				setSearchListingKind(
					seed?.listingKind ??
						(onGamesRoute
							? "game"
							: onMusicRoute
								? "music"
								: browseSurface === "tv"
									? "tv"
									: "movie"),
				);
				setPanelLayout({
					...layout,
					anchorCenterX: anchor.left + anchor.width / 2,
					anchorTop: anchor.top,
					anchorWidth: anchor.width,
					anchorHeight: anchor.height,
				});
				setDialogOpen(true);
				setPanelVisible(true);
			});
			dialog.showModal();
			if (reduceMotion) {
				requestAnimationFrame(() => {
					dialog.querySelector<HTMLInputElement>('input[name="q"]')?.focus();
				});
			}
		},
		[browseSurface, onGamesRoute, onMusicRoute, reduceMotion, searchParams],
	);

	useEffect(() => {
		registerImperativelyOpen(openDialogFromRect);
		return () => registerImperativelyOpen(null);
	}, [openDialogFromRect, registerImperativelyOpen]);

	useEffect(() => {
		registerImperativelyClose(beginClose);
		return () => registerImperativelyClose(null);
	}, [beginClose, registerImperativelyClose]);

	// Fallback if `requestOpen` runs before the root mounts (e.g. very early keydown).
	useEffect(() => {
		if (openRequestId === 0 || !pendingAnchor) return;
		openDialogFromRect(pendingAnchor);
	}, [openRequestId, pendingAnchor, openDialogFromRect]);

	/** Global shortcut — catalog search sheet (not the legacy cmdk palette). */
	useEffect(() => {
		const handler = (event: KeyboardEvent) => {
			if (
				!(event.metaKey || event.ctrlKey) ||
				event.key.toLowerCase() !== "k"
			) {
				return;
			}
			if (event.shiftKey) return;
			event.preventDefault();
			useCatalogSearchDialog.getState().requestOpen();
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, []);

	// After the open animation (~scale + layout), focus the query field (skip when reduced motion — focused above).
	useEffect(() => {
		if (!panelLayout || !panelVisible || reduceMotion) return;
		const dialog = dialogRef.current;
		if (!dialog) return;
		const id = window.setTimeout(() => {
			dialog.querySelector<HTMLInputElement>('input[name="q"]')?.focus();
		}, 280);
		return () => window.clearTimeout(id);
	}, [panelLayout, panelVisible, reduceMotion]);

	const handlePreviewPick = useCallback(
		(item: SearchDialogBrowsePreviewItem) => {
			pendingNavigationRef.current =
				item.listingKind === "tv"
					? `/tv/${item.id}`
					: item.listingKind === "game"
						? `/games/${item.id}`
						: `/movies/${item.id}`;
			beginClose();
		},
		[beginClose],
	);

	const handleMemberSelect = useCallback(
		(handle: string) => {
			pendingNavigationRef.current = `/profile/${encodeURIComponent(handle)}`;
			beginClose();
		},
		[beginClose],
	);

	const handlePersonSelect = useCallback(
		(id: number, snapshot?: { name?: string; imageUrl?: string | null }) => {
			void recordPersonSearchHit(id, {
				name: snapshot?.name,
				profileUrl: snapshot?.imageUrl,
			});
			pendingNavigationRef.current = `/people/${id}`;
			beginClose();
		},
		[beginClose],
	);

	/** Browse chrome only when there are no pills and no active text token. */
	const isEmptyDraft = searchTags.length === 0 && trimmedDraft === "";
	/** Dim + panel mount together so Framer can fade the scrim with the sheet (native `::backdrop` only clears in `close()`). */
	const showSheet = Boolean(panelLayout && panelVisible);
	const sheetLayoutReady = Boolean(panelLayout);
	const browsePreviewEnabled = sheetLayoutReady && isEmptyDraft;
	/** TMDb popular people on empty query (unsigned too); typed query uses cast/crew search. */
	const popularPeopleEnabled =
		sheetLayoutReady &&
		trimmedDraft === "" &&
		effectiveListingKind !== "game" &&
		effectiveListingKind !== "music";
	const committedLobbySearchRaw = searchParams.get("search")?.trim() ?? "";
	const committedLobbyBrowse = browseSurface === "tv" ? "tv" : "movies";
	const committedLobbySearchActive =
		Boolean(committedLobbySearchRaw) &&
		browseSurface !== "community" &&
		isHomeCatalogueSearchActive(searchParams, committedLobbyBrowse);
	const { items: browsePreviewItems, loading: browsePreviewLoading } =
		useSearchDialogBrowsePreview(
			browseCategory,
			null,
			browsePreviewEnabled && !isMusicSearch,
			effectiveListingKind === "game",
		);
	/** Tab chip (`effectiveListingKind`) drives people fetch — not `browseCategory` alone. */
	const searchDialogPopularPeopleMedia =
		effectiveListingKind === "tv"
			? "tv"
			: effectiveListingKind === "people"
				? "people"
				: "movie";
	const {
		results: popularPeopleResults,
		railItems: popularPeopleRailItems,
		loading: popularPeopleLoading,
	} = useSearchDialogPopularPeople(
		popularPeopleEnabled,
		searchDialogPopularPeopleMedia,
	);
	const searchDialogPopularPeopleRailLabel =
		effectiveListingKind === "tv"
			? "Trending on TV"
			: effectiveListingKind === "movie"
				? "Trending in film"
				: "People";
	const emptyBrowseIsPeople = isEmptyDraft && effectiveListingKind === "people";
	const popularArtists = usePopularArtists(
		sheetLayoutReady && emptyBrowseIsPeople,
	);
	const emptyBrowseIsGames = isEmptyDraft && effectiveListingKind === "game";
	const showFilmBrowseRails =
		effectiveListingKind !== "people" &&
		effectiveListingKind !== "game" &&
		effectiveListingKind !== "music";
	const searchDialogReferenceEnabled =
		dialogOpen &&
		(committedLobbySearchActive ||
			(sheetLayoutReady && (browsePreviewEnabled || !isEmptyDraft)));
	const {
		studios: browseStudios,
		loading: browseStudiosLoading,
		loaded: browseStudiosLoaded,
	} = useSearchDialogStudios(searchDialogReferenceEnabled);
	const { studios: gameStudios, loading: gameStudiosLoading } =
		useSearchDialogGameStudios(searchDialogReferenceEnabled);
	const {
		providers: browseStreamingProviders,
		loading: browseStreamingLoading,
		loaded: browseStreamingLoaded,
		needsRegion: browseStreamingNeedsRegion,
		region: browseStreamingRegion,
	} = useSearchDialogStreamingProviders(
		dialogOpen &&
			(committedLobbySearchActive ||
				(sheetLayoutReady && (browsePreviewEnabled || !isEmptyDraft))),
	);
	const catalogTmdbLanguage = useCatalogTmdbLanguage(
		sheetLayoutReady || dialogOpen,
	);
	const {
		movieGenres,
		tvGenres,
		loading: genresLoading,
	} = useSearchDialogGenres(
		sheetLayoutReady || dialogOpen,
		catalogTmdbLanguage,
	);

	// Empty sheet: keep Tab chip (`searchListingKind`) and browse rails in sync.
	useEffect(() => {
		if (!isEmptyDraft) return;
		setBrowseCategory(
			effectiveListingKind === "tv"
				? "tv"
				: effectiveListingKind === "people"
					? "people"
					: "movies",
		);
	}, [effectiveListingKind, isEmptyDraft]);

	// Keep the anchored sheet aligned with the sticky pill (and clamped to the viewport) on resize / header reflow.
	useEffect(() => {
		if (!showSheet) return;
		const trigger = homeTriggerEl ?? navSearchTriggerEl;
		if (!trigger) return;

		const syncPanelLayoutFromTrigger = () => {
			const rect = normalizeCatalogSearchAnchorRect(
				trigger.getBoundingClientRect(),
			);
			if (rect.width <= 0 || rect.height <= 0) return;
			const layout = computeCatalogSearchAnchoredPanelStyle(rect);
			setPanelLayout((prev) =>
				prev
					? {
							...prev,
							...layout,
							anchorCenterX: rect.left + rect.width / 2,
							anchorTop: rect.top,
							anchorWidth: rect.width,
							anchorHeight: rect.height,
						}
					: null,
			);
		};

		const resizeObserver = new ResizeObserver(() => {
			syncPanelLayoutFromTrigger();
		});
		resizeObserver.observe(trigger);
		window.addEventListener("resize", syncPanelLayoutFromTrigger, {
			passive: true,
		});
		return () => {
			resizeObserver.disconnect();
			window.removeEventListener("resize", syncPanelLayoutFromTrigger);
		};
	}, [showSheet, homeTriggerEl, navSearchTriggerEl]);

	useEffect(() => {
		setShellUi({ dialogOpen, showSheet });
	}, [dialogOpen, showSheet, setShellUi]);

	const suggestionGenres = mergeSearchDialogGenres(
		catalogueListingKind,
		movieGenres,
		tvGenres,
		catalogTmdbLanguage,
	);
	const showsAdultContent = useShowsAdultContent();
	const genreRailItems = useMemo(
		() =>
			buildSearchDialogGenreRailItems(
				suggestionGenres,
				catalogueListingKind,
				showsAdultContent,
			),
		[suggestionGenres, catalogueListingKind, showsAdultContent],
	);
	const genreCuratedTagCount = searchTags.filter(
		(t) => t.kind === "genre" || t.kind === "curated",
	).length;

	/**
	 * A pressed chip leaves the page with its rail and takes the focus along, so
	 * whatever is typed next would be lost. Touch is left alone: focusing there
	 * raises the keyboard over the results.
	 */
	const returnFocusToField = useCallback(() => {
		if (window.matchMedia("(pointer: coarse)").matches) return;
		dialogRef.current
			?.querySelector<HTMLInputElement>('input[name="q"]')
			?.focus();
	}, []);

	const handleStudioRailSelect = useCallback(
		(
			companyId: number | null,
			studioList?: readonly {
				id: number;
				name: string;
				logoUrl: string | null;
				catalogue?: "film" | "game";
			}[],
		) => {
			returnFocusToField();
			if (companyId == null) {
				setSearchTags((prev) => prev.filter((tag) => tag.kind !== "studio"));
				return;
			}
			const studio = findSearchDialogStudio(
				[...(studioList ?? browseStudios)],
				companyId,
			);
			if (!studio) return;
			const gameStudio = studio.catalogue === "game";
			setSearchListingKind(
				gameStudio ? "game" : catalogueListingKind === "tv" ? "tv" : "movie",
			);
			setSearchTags((prev) =>
				upsertTag(prev, {
					kind: "studio",
					id: studio.id,
					name: studio.name,
					logoUrl: studio.logoUrl,
					...(gameStudio ? { catalogue: "game" as const } : {}),
				}),
			);
		},
		[browseStudios, catalogueListingKind, returnFocusToField],
	);

	const handleStreamingRailSelect = useCallback(
		(providerId: number | null) => {
			returnFocusToField();
			if (providerId == null) {
				setSearchTags((prev) => prev.filter((tag) => tag.kind !== "streaming"));
				return;
			}
			const platform = findSearchDialogStreamingProvider(
				browseStreamingProviders,
				providerId,
			);
			if (!platform) return;
			setSearchTags((prev) =>
				upsertTag(prev, {
					kind: "streaming",
					id: platform.id,
					name: platform.name,
					logoUrl: platform.logoUrl,
				}),
			);
		},
		[browseStreamingProviders, returnFocusToField],
	);

	const selectListingKind = useCallback((next: SearchDialogListingKind) => {
		setSearchListingKind(next);
		setBrowseCategory(
			next === "tv" ? "tv" : next === "people" ? "people" : "movies",
		);
		setSearchTags((prev) => {
			const withoutGameStudios = prev.filter(
				(tag) =>
					tag.kind !== "gameFacet" &&
					tag.kind !== "musicFacet" &&
					!(tag.kind === "studio" && tag.catalogue === "game"),
			);
			if (next === "people" || next === "game" || next === "music") {
				// People, games and music are their own catalogues — drop film and TV filter pills.
				return withoutGameStudios.filter(
					(tag) =>
						tag.kind !== "media" &&
						tag.kind !== "studio" &&
						tag.kind !== "streaming" &&
						tag.kind !== "genre" &&
						(tag.kind !== "curated" || (next === "game" && isAdultTag(tag))),
				);
			}
			// Films have no network, so that filter would silently do nothing.
			const kept =
				next === "movie"
					? withoutGameStudios.filter(
							(tag) => !(tag.kind === "studio" && tag.catalogue === "network"),
						)
					: withoutGameStudios;
			if (!kept.some((tag) => tag.kind === "media")) return kept;
			return upsertTag(kept, {
				kind: "media",
				listingKind: next,
			});
		});
	}, []);
	const handleListingKindCycle = useCallback(() => {
		selectListingKind(cycleSearchListingKind(effectiveListingKind));
	}, [effectiveListingKind, selectListingKind]);

	const handleGenreRailSelect = useCallback(
		(item: SearchDialogGenreRailItem) => {
			returnFocusToField();
			if (item.kind === "curated") {
				setSearchTags((prev) => {
					const exists = prev.some(
						(tag) => tag.kind === "curated" && tag.slug === item.slug,
					);
					if (exists) {
						return prev.filter(
							(tag) => !(tag.kind === "curated" && tag.slug === item.slug),
						);
					}
					return upsertTag(prev, {
						kind: "curated",
						slug: item.slug,
						label: item.label,
					});
				});
				return;
			}
			setSearchTags((prev) => {
				const exists = prev.some(
					(tag) =>
						tag.kind === "genre" &&
						tag.id === item.id &&
						tag.listingKind === item.listingKind,
				);
				if (exists) {
					return prev.filter(
						(tag) =>
							!(
								tag.kind === "genre" &&
								tag.id === item.id &&
								tag.listingKind === item.listingKind
							),
					);
				}
				return upsertTag(prev, {
					kind: "genre",
					id: item.id,
					name: item.name,
					listingKind: item.listingKind,
				});
			});
		},
		[returnFocusToField],
	);

	const structuredSearch = useCatalogueTagSearch(
		searchTags,
		freeText,
		showSheet && searchTags.length > 0 && !isPeopleSearch && !isMusicSearch,
		isGameSearch ? "game" : catalogueListingKind,
	);
	const {
		results: plainSearchResults,
		totalResults: plainSearchTotalResults,
		loading: plainSearchLoading,
		setupHint: plainSetupHint,
		loadMore: loadMoreGameSearch,
	} = useCatalogTextSearch(
		searchTags.length === 0 && !isPeopleSearch && !isMusicSearch
			? freeText
			: "",
		isGameSearch ? "game" : catalogueListingKind,
	);
	const usesStructuredSearch = structuredSearch.active;
	const musicFacet = searchTags.find(
		(tag): tag is Extract<SearchTag, { kind: "musicFacet" }> =>
			tag.kind === "musicFacet",
	);
	const musicSearch = useMusicSearch(
		freeText,
		showSheet && isMusicSearch,
		musicFacet ?? null,
	);
	const loadMoreGames = usesStructuredSearch
		? structuredSearch.loadMoreGames
		: loadMoreGameSearch;
	const catalogueLoading = usesStructuredSearch
		? structuredSearch.loading
		: plainSearchLoading;
	const dialogSearchResults = isGameSearch
		? usesStructuredSearch
			? structuredSearch.catalogueResults
			: plainSearchResults
		: (usesStructuredSearch
				? structuredSearch.catalogueResults
				: plainSearchResults
			).slice(0, SEARCH_DIALOG_MAX_RESULTS);
	const isListsMode = tagState.resultMode === "lists";
	/** Studio, streaming, genre and curated pills (media and lists are modes). */
	const hasFilterTags = searchTags.some(
		(tag) => tag.kind !== "media" && tag.kind !== "lists",
	);
	const catalogueFoundNothing =
		!isEmptyDraft &&
		!isListsMode &&
		!isPeopleSearch &&
		!isMusicSearch &&
		!catalogueLoading &&
		dialogSearchResults.length === 0;
	const peopleSearch = usePeopleTabSearch(freeText, {
		enabled: showSheet && isPeopleSearch && searchTags.length === 0,
		lookUpMembers: showSheet && catalogueFoundNothing && !hasFilterTags,
	});
	const artistSearch = useArtistSearch(
		freeText,
		showSheet && isPeopleSearch && searchTags.length === 0,
	);
	const artistResults = artistSearch.artists;
	const [tabFinishesName, setTabFinishesName] = useState(false);
	const catalogueCompletionNames = useSearchCompletionNames({
		kind:
			isListsMode || effectiveListingKind === "music"
				? "lists"
				: effectiveListingKind,
		rows: usesStructuredSearch
			? structuredSearch.catalogueResults
			: plainSearchResults,
		people: peopleSearch,
	});
	const completionNames =
		isMusicSearch && !musicSearch.isBrowsing
			? musicSearch.names
			: catalogueCompletionNames;
	const memberResults = peopleSearch.members;
	// Drawn and picked in this order, so the arrow keys match the screen.
	const dialogPeopleResults = useMemo(
		() =>
			photosFirst(peopleSearch.castCrew.slice(0, SEARCH_DIALOG_MAX_RESULTS)),
		[peopleSearch.castCrew],
	);
	const peopleResultCount =
		memberResults.length + artistResults.length + dialogPeopleResults.length;
	const searchLoading = isMusicSearch
		? musicSearch.isLoading
		: isPeopleSearch
			? peopleSearch.loading
			: catalogueLoading;
	const setupHint = isPeopleSearch
		? peopleSearch.setupHint
		: usesStructuredSearch
			? structuredSearch.setupHint
			: plainSetupHint;

	// Skeletons keep the current size; the panel moves once, to the real results.
	const {
		panelRef,
		wellRef,
		contentRef,
		height: fittedPanelHeight,
	} = useFittedPanelHeight(!isEmptyDraft && searchLoading);

	const searchFoundNothing =
		!isEmptyDraft &&
		!searchLoading &&
		(isListsMode
			? structuredSearch.listResults.length === 0
			: isMusicSearch
				? musicSearch.items.length === 0 && !musicSearch.hasFailed
				: isPeopleSearch
					? peopleResultCount === 0 && !artistSearch.isLoading
					: dialogSearchResults.length === 0);
	const resultMode: SearchDialogResultMode = isListsMode
		? "lists"
		: effectiveListingKind;
	const listsNeedSignIn = isListsMode && structuredSearch.needsSignIn;
	const hasQuery = trimmedDraft !== "";
	const emptyStateCopy = listsNeedSignIn
		? {
				title: "Sign in to search your lists",
				description: "The lists you make are kept with your account.",
			}
		: searchDialogEmptyStateCopy({
				mode: resultMode,
				hasQuery,
				hasFilters: hasFilterTags,
			});
	const emptyStateAction = setupHint
		? null
		: searchDialogEmptyStateAction({
				mode: resultMode,
				hasQuery,
				hasFilters: hasFilterTags,
				memberMatchCount: peopleSearch.memberMatchCount,
			});
	const emptyStateActionPending =
		catalogueFoundNothing && peopleSearch.memberMatchesLoading;
	const emptyStateHasAction =
		searchFoundNothing &&
		!emptyStateActionPending &&
		(listsNeedSignIn || emptyStateAction !== null);

	const runEmptyStateAction = () => {
		if (listsNeedSignIn) {
			// The account dialog cannot sit above this modal's top layer.
			beginClose();
			openGuestAccountDialog();
			return;
		}
		if (!emptyStateAction) return;
		switch (emptyStateAction.kind) {
			case "open-lists":
				pendingNavigationRef.current = "/lists";
				beginClose();
				return;
			case "clear-filters":
				setSearchTags((prev) => prev.filter((tag) => tag.kind === "media"));
				break;
			case "see-people":
				selectListingKind("people");
				break;
			case "clear-search":
				setFreeText("");
				break;
			default: {
				const _exhaustive: never = emptyStateAction;
				return _exhaustive;
			}
		}
		// The pressed button is about to unmount — keep typing where it was.
		dialogRef.current
			?.querySelector<HTMLInputElement>('input[name="q"]')
			?.focus();
	};

	type EmptyBrowseKeyboardPick =
		| { type: "recent"; entry: RecentSearchEntryV2 }
		| { type: "studio"; id: number; selected: boolean }
		| { type: "streaming"; id: number; selected: boolean }
		| { type: "genre"; item: SearchDialogGenreRailItem }
		| { type: "preview"; item: SearchDialogBrowsePreviewItem }
		| { type: "music"; href: string }
		| { type: "personRail"; item: SearchDialogPeopleRailItem }
		| {
				type: "personList";
				id: number;
				name: string;
				profileUrl: string | null;
		  };

	const emptyBrowseKeyboard = useMemo(() => {
		const sections: SearchDialogEmptyBrowseSection[] = [];
		const picks: EmptyBrowseKeyboardPick[] = [];
		const indexBase = {
			recent: null as number | null,
			studios: null as number | null,
			streaming: null as number | null,
			genres: null as number | null,
			preview: null as number | null,
			peopleRail: null as number | null,
			popularArtists: null as number | null,
			popularPeople: null as number | null,
		};

		if (!isEmptyDraft || tagState.resultMode === "lists") {
			return { sections, picks, totalCount: 0, indexBase };
		}

		let offset = 0;
		const pushRail = (
			key: keyof typeof indexBase,
			count: number,
			fill: (local: number) => void,
		) => {
			if (count <= 0) return;
			indexBase[key] = offset;
			sections.push({ kind: "rail", count });
			for (let local = 0; local < count; local++) fill(local);
			offset += count;
		};
		const pushList = (
			key: keyof typeof indexBase,
			count: number,
			fill: (local: number) => void,
		) => {
			if (count <= 0) return;
			indexBase[key] = offset;
			sections.push({ kind: "list", count });
			for (let local = 0; local < count; local++) fill(local);
			offset += count;
		};

		pushRail("recent", recentQueries.length, (local) => {
			picks.push({ type: "recent", entry: recentQueries[local] });
		});

		if (emptyBrowseIsPeople) {
			pushList("popularArtists", popularArtists.artists.length, (local) => {
				const artist = popularArtists.artists[local];
				if (artist) {
					picks.push({ type: "music", href: `/music/artists/${artist.id}` });
				}
			});
			pushList("popularPeople", popularPeopleResults.length, (local) => {
				const hit = popularPeopleResults[local];
				if (!hit) return;
				picks.push({
					type: "personList",
					id: hit.id,
					name: hit.name,
					profileUrl: hit.profileUrl ?? null,
				});
			});
			return { sections, picks, totalCount: picks.length, indexBase };
		}

		if (effectiveListingKind === "music") {
			pushRail("preview", musicSearch.items.length, (local) => {
				const item = musicSearch.items[local];
				if (item) picks.push({ type: "music", href: item.href });
			});
			return { sections, picks, totalCount: picks.length, indexBase };
		}

		if (effectiveListingKind === "game") {
			pushRail("studios", gameStudios.length, (local) => {
				const studio = gameStudios[local];
				if (!studio) return;
				picks.push({
					type: "studio",
					id: studio.id,
					selected: tagState.studioId === studio.id,
				});
			});
			pushRail("preview", browsePreviewItems.length, (local) => {
				const item = browsePreviewItems[local];
				if (!item) return;
				picks.push({ type: "preview", item });
			});
			return { sections, picks, totalCount: picks.length, indexBase };
		}

		if (showFilmBrowseRails) {
			pushRail("studios", browseStudios.length, (local) => {
				const studio = browseStudios[local];
				if (!studio) return;
				picks.push({
					type: "studio",
					id: studio.id,
					selected: tagState.studioId === studio.id,
				});
			});
			if (!browseStreamingNeedsRegion) {
				pushRail("streaming", browseStreamingProviders.length, (local) => {
					const provider = browseStreamingProviders[local];
					if (!provider) return;
					picks.push({
						type: "streaming",
						id: provider.id,
						selected: tagState.streamingProviderId === provider.id,
					});
				});
			}
			pushRail("genres", genreRailItems.length, (local) => {
				const item = genreRailItems[local];
				if (!item) return;
				picks.push({ type: "genre", item });
			});
			pushRail("preview", browsePreviewItems.length, (local) => {
				const item = browsePreviewItems[local];
				if (!item) return;
				picks.push({ type: "preview", item });
			});
			pushRail("peopleRail", popularPeopleRailItems.length, (local) => {
				const item = popularPeopleRailItems[local];
				if (!item) return;
				picks.push({ type: "personRail", item });
			});
		}

		return { sections, picks, totalCount: picks.length, indexBase };
	}, [
		browsePreviewItems,
		browseStreamingNeedsRegion,
		browseStreamingProviders,
		browseStudios,
		effectiveListingKind,
		emptyBrowseIsPeople,
		showFilmBrowseRails,
		genreRailItems,
		isEmptyDraft,
		popularArtists.artists,
		popularPeopleRailItems,
		popularPeopleResults,
		recentQueries,
		tagState.resultMode,
		tagState.studioId,
		tagState.streamingProviderId,
		gameStudios,
		musicSearch.items,
	]);

	const popularPeopleRail =
		emptyBrowseIsPeople || emptyBrowseIsGames ? null : (
			<SearchDialogPeopleRail
				items={popularPeopleRailItems}
				loading={popularPeopleLoading}
				label={searchDialogPopularPeopleRailLabel}
				keyboardFocusedIndex={
					emptyBrowseKeyboard.totalCount > 0 ? keyboardResultIndex : null
				}
				resultIndexBase={emptyBrowseKeyboard.indexBase.peopleRail ?? 0}
				onPick={(item) =>
					handlePersonSelect(Number(item.id), {
						name: item.name,
						imageUrl: item.imageUrl,
					})
				}
			/>
		);

	const searchDialogKeyboardResultCount = useMemo(() => {
		// An empty section's only stop is its next-step button.
		if (searchFoundNothing) return emptyStateHasAction ? 1 : 0;
		if (tagState.resultMode === "lists") return 0;
		if (isEmptyDraft) return emptyBrowseKeyboard.totalCount;
		if (isMusicSearch) return musicSearch.items.length;
		if (isPeopleSearch) return peopleResultCount;
		return dialogSearchResults.length;
	}, [
		isMusicSearch,
		musicSearch.items.length,
		dialogSearchResults.length,
		emptyBrowseKeyboard.totalCount,
		emptyStateHasAction,
		isEmptyDraft,
		isPeopleSearch,
		peopleResultCount,
		searchFoundNothing,
		tagState.resultMode,
	]);

	const searchDialogResultKeyboardLayout = useMemo(() => {
		if (isEmptyDraft) return "rail" as const;
		if (isPeopleSearch) return "list" as const;
		return "grid" as const;
	}, [isEmptyDraft, isPeopleSearch]);

	const searchDialogResultKeyboardEnabled = searchDialogKeyboardResultCount > 0;

	/** More games loading while scrolling only adds to the end, so the place is kept. */
	const keyboardResetCount = isGameSearch
		? Math.min(1, searchDialogKeyboardResultCount)
		: searchDialogKeyboardResultCount;
	useEffect(() => {
		setKeyboardResultIndex(null);
	}, [
		effectiveListingKind,
		isPeopleSearch,
		emptyBrowseKeyboard.totalCount,
		keyboardResetCount,
		searchTags,
		trimmedDraft,
	]);

	// A new search starts at its best match, not wherever the last one was left.
	useEffect(() => {
		searchBodyScrollRef.current?.scrollTo({ top: 0 });
	}, [effectiveListingKind, searchTags, trimmedDraft]);

	useEffect(() => {
		if (keyboardResultIndex == null || !showSheet) return;
		const dialog = dialogRef.current;
		if (!dialog?.open) return;
		const target = dialog.querySelector<HTMLElement>(
			`[data-search-dialog-result-index="${keyboardResultIndex}"]`,
		);
		target?.scrollIntoView({
			block: "nearest",
			inline: "nearest",
			behavior: "smooth",
		});
	}, [keyboardResultIndex, showSheet]);

	const footerResultCount = isEmptyDraft
		? emptyBrowseKeyboard.totalCount
		: tagState.resultMode === "lists"
			? structuredSearch.listResults.length
			: isMusicSearch
				? musicSearch.items.length
				: isPeopleSearch
					? peopleSearch.total + artistResults.length
					: usesStructuredSearch
						? structuredSearch.catalogueTotalResults
						: plainSearchTotalResults;

	const dialogTagRow = searchTags.filter((tag) => tag.kind !== "media");
	const selectedStudioTag = searchTags.find(
		(tag): tag is Extract<SearchTag, { kind: "studio" }> =>
			tag.kind === "studio",
	);

	/**
	 * Screen reader status while searching and for result counts. Empty states are
	 * visible text inside the same live region, so they announce themselves.
	 */
	const searchResultsStatusMessage = useMemo(() => {
		if (isEmptyDraft || searchFoundNothing) return "";
		if (searchLoading) return "Searching";
		if (tagState.resultMode === "lists") {
			const n = structuredSearch.listResults.length;
			return `${n} ${n === 1 ? "list" : "lists"} found`;
		}
		if (isMusicSearch) {
			const n = musicSearch.items.length;
			return musicSearch.hasFailed
				? ""
				: `${n} ${n === 1 ? "result" : "results"} found`;
		}
		if (isPeopleSearch) {
			return `${peopleResultCount} ${peopleResultCount === 1 ? "person" : "people"} found`;
		}
		return `${dialogSearchResults.length} ${catalogueResultNoun} found`;
	}, [
		isEmptyDraft,
		searchFoundNothing,
		searchLoading,
		tagState.resultMode,
		structuredSearch.listResults.length,
		isMusicSearch,
		musicSearch.items.length,
		musicSearch.hasFailed,
		isPeopleSearch,
		peopleResultCount,
		dialogSearchResults.length,
		catalogueResultNoun,
	]);

	const recentGenreOptions = useMemo(
		() => ({
			movieGenres,
			tvGenres,
			streamingProviders: browseStreamingProviders,
		}),
		[movieGenres, tvGenres, browseStreamingProviders],
	);

	const searchBodyScrollContentKey = useMemo(
		() =>
			[
				isEmptyDraft ? "browse" : "search",
				browseCategory,
				tagState.resultMode,
				dialogSearchResults.length,
				structuredSearch.listResults.length,
				peopleResultCount,
				searchLoading ? "loading" : "idle",
				recentQueries.length,
				browsePreviewItems.length,
				musicSearch.items.length,
			].join("\0"),
		[
			isEmptyDraft,
			browseCategory,
			tagState.resultMode,
			dialogSearchResults.length,
			structuredSearch.listResults.length,
			peopleResultCount,
			searchLoading,
			recentQueries.length,
			browsePreviewItems.length,
			musicSearch.items.length,
		],
	);
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		searchBodyScrollRef,
		showSheet,
		searchBodyScrollContentKey,
	);

	useEffect(() => {
		const el = searchBodyScrollRef.current;
		if (!el || !showSheet || !isGameSearch || isEmptyDraft) return;
		const onScroll = () => {
			const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
			if (remaining > 280) return;
			loadMoreGames();
		};
		el.addEventListener("scroll", onScroll, { passive: true });
		onScroll();
		return () => el.removeEventListener("scroll", onScroll);
	}, [
		isEmptyDraft,
		isGameSearch,
		loadMoreGames,
		dialogSearchResults.length,
		showSheet,
	]);

	// Re-read localStorage when route or genre locale changes so chip labels stay current.
	useEffect(() => {
		void pathname;
		setRecentQueries(readHomeSearchRecents(browseStudios, recentGenreOptions));
	}, [pathname, browseStudios, recentGenreOptions]);

	// Reopen ⌘K on `/home` with committed `?search=` — restore pills + free text from URL.
	useEffect(() => {
		if (!dialogOpen || !hydrateFromUrlOnOpenRef.current) return;
		const raw = searchParams.get("search")?.trim();
		if (!raw) {
			hydrateFromUrlOnOpenRef.current = false;
			return;
		}
		const catalogueBrowse = browseSurface === "tv" ? "tv" : "movies";
		if (
			browseSurface === "community" ||
			!isHomeCatalogueSearchActive(searchParams, catalogueBrowse)
		) {
			hydrateFromUrlOnOpenRef.current = false;
			return;
		}
		if (browseStudiosLoading || genresLoading || browseStreamingLoading) {
			return;
		}
		if (
			committedCatalogueSearchNeedsTagMetadata(raw) &&
			committedLobbySearchActive &&
			!browseStudiosLoaded &&
			!/studio:\d+/i.test(raw)
		) {
			return;
		}
		if (
			committedCatalogueSearchNeedsTagMetadata(raw) &&
			committedLobbySearchActive &&
			!browseStreamingLoaded &&
			!committedSearchHasStableStreamingIdToken(raw)
		) {
			return;
		}

		const { tags, freeText: restoredText } = parseHomeCatalogueSearchParam(
			raw,
			browseStudios,
			{ movieGenres, tvGenres, streamingProviders: browseStreamingProviders },
		);
		setSearchTags(tags);
		setFreeText(restoredText);
		const media = tags.find(
			(t): t is Extract<SearchTag, { kind: "media" }> => t.kind === "media",
		);
		if (media) {
			setSearchListingKind(media.listingKind);
			setBrowseCategory(media.listingKind === "tv" ? "tv" : "movies");
		} else if (tags.some((t) => t.kind === "curated" && t.slug === "anime")) {
			setSearchListingKind("tv");
			setBrowseCategory("tv");
		} else {
			setSearchListingKind(browseSurface === "tv" ? "tv" : "movie");
		}
		hydrateFromUrlOnOpenRef.current = false;
	}, [
		browseSurface,
		browseStudios,
		browseStudiosLoaded,
		browseStudiosLoading,
		browseStreamingLoaded,
		browseStreamingLoading,
		browseStreamingProviders,
		committedLobbySearchActive,
		dialogOpen,
		genresLoading,
		movieGenres,
		searchParams,
		tvGenres,
	]);

	const submitQuery = useCallback(() => {
		setRecentQueries(
			recordHomeSearchRecent(
				searchTags,
				trimmedDraft,
				browseStudios,
				recentGenreOptions,
			),
		);
	}, [searchTags, trimmedDraft, browseStudios, recentGenreOptions]);

	/** Enter on catalogue drafts — commit to `/home?search=` or record recents only. */
	const commitOrSubmitDraft = useCallback(() => {
		// Music opens from its results; `/home?search=` only knows films and shows.
		if (isMusicSearch) return;
		// People mode opens via row tap — Enter just records the query.
		if (isPeopleSearch) {
			submitQuery();
			return;
		}
		if (canCommitCatalogueSearch(searchTags, trimmedDraft)) {
			submitQuery();
			const targetBrowse = resolveCommitBrowseFromDraft(
				searchTags,
				catalogueListingKind,
			);
			const href = buildHomeCatalogueSearchCommitHref({
				browse: targetBrowse,
				tags: searchTags,
				freeText: trimmedDraft,
				currentParams: new URLSearchParams(searchParams.toString()),
			});
			const onHome = pathname === "/home" || pathname.endsWith("/home");
			const currentTmdbBrowse =
				browseSurface === "tv"
					? "tv"
					: browseSurface === "movies"
						? "movies"
						: null;
			const needsBrowseFix =
				onHome &&
				(browseSurface === "community" ||
					(currentTmdbBrowse != null && targetBrowse !== currentTmdbBrowse));

			if (!onHome || needsBrowseFix) {
				router.push(href);
			} else {
				router.replace(href, { scroll: false });
			}
			beginClose();
			return;
		}
		submitQuery();
	}, [
		beginClose,
		browseSurface,
		catalogueListingKind,
		isMusicSearch,
		isPeopleSearch,
		pathname,
		router,
		searchParams,
		searchTags,
		submitQuery,
		trimmedDraft,
	]);

	const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		commitOrSubmitDraft();
	};

	const handleRecentPick = (entry: RecentSearchEntryV2) => {
		returnFocusToField();
		const { tags, freeText: restoredText } = restoreFromHomeSearchRecent(
			entry,
			recentGenreOptions,
		);
		setSearchTags(tags);
		setFreeText(restoredText);
		const media = tags.find(
			(t): t is Extract<SearchTag, { kind: "media" }> => t.kind === "media",
		);
		if (media) setSearchListingKind(media.listingKind);
		setRecentQueries(
			recordHomeSearchRecent(
				tags,
				restoredText,
				browseStudios,
				recentGenreOptions,
			),
		);
	};

	const handleRecentRemove = (entry: RecentSearchEntryV2) => {
		setRecentQueries(
			removeHomeSearchRecent(entry.label, browseStudios, recentGenreOptions),
		);
	};

	const handleCatalogSearchPick = (
		id: number,
		kindOverride?: "movie" | "tv" | "game",
	) => {
		if (trimmedDraft || searchTags.length > 0) {
			setRecentQueries(
				recordHomeSearchRecent(
					searchTags,
					trimmedDraft,
					browseStudios,
					recentGenreOptions,
				),
			);
		}
		// Category body passes the row's own kind; legacy catalog grid relies on
		// the Movies/Shows chip / media tag (people mode never hits this path).
		const kind = kindOverride ?? (isGameSearch ? "game" : catalogueListingKind);
		pendingNavigationRef.current =
			kind === "tv"
				? `/tv/${id}`
				: kind === "game"
					? `/games/${id}`
					: `/movies/${id}`;
		beginClose();
	};

	const handleMusicPick = useCallback(
		(href: string) => {
			pendingNavigationRef.current = href;
			beginClose();
		},
		[beginClose],
	);

	const pickKeyboardFocusedResult = useCallback(() => {
		if (keyboardResultIndex == null) return;
		if (isEmptyDraft) {
			const pick = emptyBrowseKeyboard.picks[keyboardResultIndex];
			if (!pick) return;
			switch (pick.type) {
				case "recent":
					handleRecentPick(pick.entry);
					return;
				case "studio":
					handleStudioRailSelect(
						pick.selected ? null : pick.id,
						effectiveListingKind === "game" ? gameStudios : browseStudios,
					);
					return;
				case "streaming":
					handleStreamingRailSelect(pick.selected ? null : pick.id);
					return;
				case "genre":
					handleGenreRailSelect(pick.item);
					return;
				case "preview":
					handlePreviewPick(pick.item);
					return;
				case "music":
					handleMusicPick(pick.href);
					return;
				case "personRail":
					handlePersonSelect(Number(pick.item.id), {
						name: pick.item.name,
						imageUrl: pick.item.imageUrl,
					});
					return;
				case "personList":
					handlePersonSelect(pick.id, {
						name: pick.name,
						imageUrl: pick.profileUrl,
					});
					return;
				default: {
					const _exhaustive: never = pick;
					return _exhaustive;
				}
			}
		}
		if (searchFoundNothing) {
			runEmptyStateAction();
			return;
		}
		if (isMusicSearch) {
			const hit = musicSearch.items[keyboardResultIndex];
			if (hit) handleMusicPick(hit.href);
			return;
		}
		if (isPeopleSearch) {
			const member = memberResults[keyboardResultIndex];
			if (member) {
				handleMemberSelect(member.handle);
				return;
			}
			const artistIndex = keyboardResultIndex - memberResults.length;
			const artist = artistResults[artistIndex];
			if (artist) {
				handleMusicPick(`/music/artists/${artist.id}`);
				return;
			}
			const hit = dialogPeopleResults[artistIndex - artistResults.length];
			if (!hit) return;
			handlePersonSelect(hit.id, {
				name: hit.name,
				imageUrl: hit.profileUrl ?? null,
			});
			return;
		}
		const hit = dialogSearchResults[keyboardResultIndex];
		if (!hit) return;
		handleCatalogSearchPick(hit.id);
	}, [
		artistResults,
		dialogPeopleResults,
		dialogSearchResults,
		emptyBrowseKeyboard.picks,
		handleCatalogSearchPick,
		handleGenreRailSelect,
		handleMemberSelect,
		handleMusicPick,
		isMusicSearch,
		musicSearch.items,
		handlePersonSelect,
		handlePreviewPick,
		handleRecentPick,
		handleStreamingRailSelect,
		handleStudioRailSelect,
		isEmptyDraft,
		isPeopleSearch,
		keyboardResultIndex,
		memberResults,
		runEmptyStateAction,
		searchFoundNothing,
		browseStudios,
		effectiveListingKind,
		gameStudios,
	]);

	const moveFocusOnScreen = useCallback(
		(focusedIndex: number | null, direction: SearchDialogResultArrow) =>
			moveSpatialFocus(
				focusedIndex,
				dialogRef.current ? readSpatialItems(dialogRef.current) : [],
				direction,
			),
		[],
	);

	const searchDialogResultKeyboard = useMemo(
		() => ({
			enabled: searchDialogResultKeyboardEnabled,
			focusedIndex: keyboardResultIndex,
			resultCount: searchDialogKeyboardResultCount,
			layout: searchDialogResultKeyboardLayout,
			gridColumns: posterGridColumns,
			emptyBrowseSections: isEmptyDraft
				? emptyBrowseKeyboard.sections
				: undefined,
			moveFocus:
				(effectiveListingKind === "people" ||
					isShowSearch ||
					isGameSearch ||
					isMusicSearch) &&
				!searchFoundNothing
					? moveFocusOnScreen
					: undefined,
			onFocusIndexChange: setKeyboardResultIndex,
			onPickFocused: pickKeyboardFocusedResult,
		}),
		[
			effectiveListingKind,
			emptyBrowseKeyboard.sections,
			moveFocusOnScreen,
			searchFoundNothing,
			isEmptyDraft,
			isGameSearch,
			isMusicSearch,
			isShowSearch,
			keyboardResultIndex,
			pickKeyboardFocusedResult,
			posterGridColumns,
			searchDialogKeyboardResultCount,
			searchDialogResultKeyboardEnabled,
			searchDialogResultKeyboardLayout,
		],
	);

	const tagSuggestionCount = useMemo(
		() =>
			(isPeopleSearch || isMusicSearch
				? rankPeopleTabSuggestions(freeText, searchTags)
				: rankTagSuggestions(
						freeText,
						browseStudios,
						suggestionGenres,
						catalogueListingKind,
						searchTags,
						browseStreamingProviders,
						showsAdultContent,
					)
			).length,
		[
			freeText,
			isMusicSearch,
			isPeopleSearch,
			browseStudios,
			suggestionGenres,
			catalogueListingKind,
			searchTags,
			browseStreamingProviders,
			showsAdultContent,
		],
	);

	// Empty browse: patrons click the scroll body and the query input blurs — keep arrow/Enter working.
	useEffect(() => {
		if (!showSheet || !searchDialogResultKeyboardEnabled) return;

		const onKeyDown = (event: KeyboardEvent) => {
			const dialog = dialogRef.current;
			if (!dialog?.open) return;

			const queryInput =
				dialog.querySelector<HTMLInputElement>('input[name="q"]');
			if (event.target === queryInput) return;

			if (tagSuggestionCount > 0) return;

			const arrow = searchDialogResultArrowFromKey(event.key);
			if (arrow) {
				event.preventDefault();
				const sections = emptyBrowseKeyboard.sections;
				const { moveFocus } = searchDialogResultKeyboard;
				if (moveFocus) {
					setKeyboardResultIndex((prev) => moveFocus(prev, arrow));
					return;
				}
				setKeyboardResultIndex((prev) =>
					isEmptyDraft && sections.length > 0
						? moveSearchDialogEmptyBrowseFocus(prev, sections, arrow)
						: moveSearchDialogResultFocus(
								prev,
								searchDialogKeyboardResultCount,
								arrow,
								posterGridColumns,
								searchDialogResultKeyboardLayout,
							),
				);
				return;
			}

			if (event.key === "Enter" && keyboardResultIndex != null) {
				event.preventDefault();
				pickKeyboardFocusedResult();
			}
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [
		showSheet,
		searchDialogResultKeyboardEnabled,
		tagSuggestionCount,
		searchDialogKeyboardResultCount,
		searchDialogResultKeyboard,
		posterGridColumns,
		searchDialogResultKeyboardLayout,
		keyboardResultIndex,
		pickKeyboardFocusedResult,
		isEmptyDraft,
		emptyBrowseKeyboard.sections,
	]);

	const emptyState = searchFoundNothing ? (
		<SearchDialogEmptyState
			key={resultMode}
			mode={resultMode}
			title={emptyStateCopy.title}
			description={setupHint ?? emptyStateCopy.description}
			action={
				listsNeedSignIn
					? { label: "Sign in", onPress: runEmptyStateAction }
					: emptyStateAction
						? { label: emptyStateAction.label, onPress: runEmptyStateAction }
						: null
			}
			actionPending={emptyStateActionPending}
			keyboardFocused={keyboardResultIndex === 0}
		/>
	) : null;

	const catalogSearchDialog = (
		<dialog
			ref={dialogRef}
			id={CATALOG_SEARCH_DIALOG_ID}
			aria-labelledby={titleId}
			className={cn(
				"fixed inset-0 z-50 m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0",
				// Block scroll chaining to the page behind the modal (wheel / touch overscroll).
				"overscroll-none",
				// Opacity + blur live on the in-dialog `motion` scrim so they track the exit animation;
				// the native backdrop would otherwise linger until `dialog.close()` runs.
				"backdrop:bg-transparent",
			)}
			// Let Framer finish the exit animation before the modal dismisses.
			onCancel={(event) => {
				event.preventDefault();
				beginClose();
			}}
			onClose={() => {
				setDialogOpen(false);
				setPanelLayout(null);
				setPanelVisible(false);
				setSearchTags([]);
				setFreeText("");
				hydrateFromUrlOnOpenRef.current = false;
				pendingNavigationRef.current = null;
			}}
		>
			<CatalogSearchTooltipPortalProvider
				container={catalogSearchTooltipPortal}
			>
				<AnimatePresence mode="sync" onExitComplete={finalizeDialogClose}>
					{showSheet ? (
						<motion.div
							key="home-sticky-search-dim"
							aria-hidden
							className={cn(
								"absolute inset-0 z-0",
								softwareGpu ? "bg-black/70" : "bg-black/55 backdrop-blur-[2px]",
							)}
							initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							transition={
								reduceMotion
									? { duration: 0 }
									: {
											duration: 0.26,
											ease: [0.165, 0.84, 0.44, 1],
										}
							}
							onMouseDown={(event) => {
								if (event.target === event.currentTarget) {
									beginClose();
								}
							}}
						/>
					) : null}
					{showSheet && panelLayout ? (
						<motion.div
							key="home-sticky-search-panel"
							ref={panelRef}
							className={cn(
								// Clip horizontal overflow while width animates; body scrolls vertically inside.
								// Panel is absolute inside a viewport-fixed dialog (portaled to body).
								"absolute z-10 flex min-w-0 origin-top flex-col gap-2.5 overflow-hidden rounded-4xl bg-card text-foreground",
								"transition-[height] duration-[260ms] ease-[cubic-bezier(0.165,0.84,0.44,1)] motion-reduce:transition-none",
							)}
							style={{
								maxHeight: panelLayout.maxHeight,
								height:
									fittedPanelHeight === null
										? undefined
										: Math.min(fittedPanelHeight, panelLayout.maxHeight),
							}}
							initial={
								reduceMotion
									? {
											top: panelLayout.top,
											left: panelLayout.left,
											width: panelLayout.width,
											scale: 1,
											opacity: 1,
										}
									: {
											top: panelLayout.anchorTop,
											left: clampCatalogSearchPanelLeftFromCenter(
												panelLayout.anchorCenterX,
												panelLayout.anchorWidth,
											),
											width: panelLayout.anchorWidth,
											scale: 0.94,
											opacity: 0.88,
										}
							}
							animate={{
								top: panelLayout.top,
								left: panelLayout.left,
								width: panelLayout.width,
								scale: 1,
								opacity: 1,
							}}
							exit={
								reduceMotion
									? { opacity: 0 }
									: {
											scale: 0.94,
											opacity: 0,
										}
							}
							transition={
								reduceMotion
									? { duration: 0 }
									: {
											duration: 0.26,
											ease: [0.165, 0.84, 0.44, 1],
										}
							}
						>
							<h2 id={titleId} className="sr-only">
								Search films, TV, people, games, and music
							</h2>
							<div className="relative shrink-0 px-2.5 pt-2.5">
								<form
									onSubmit={handleFormSubmit}
									className="catalog-search-query flex min-w-0 items-center gap-[15px] rounded-full pr-10 pl-2.5"
								>
									<label
										htmlFor="home-sticky-search-dialog-input"
										className="sr-only"
									>
										Query
									</label>
									<IconSearchDialogMagnifier
										size={20}
										className="shrink-0 text-muted-foreground"
										aria-hidden
									/>
									<div className="scrollbar-none flex min-w-0 flex-1 flex-nowrap items-center gap-[5px] overflow-x-auto">
										{dialogTagRow.map((tag) => (
											<SearchTagPill
												key={searchTagKey(tag)}
												tag={tag}
												density="dialog"
												onRemove={() => {
													returnFocusToField();
													setSearchTags((prev) =>
														prev.filter(
															(row) => searchTagKey(row) !== searchTagKey(tag),
														),
													);
												}}
											/>
										))}
										{/* Query + “in Movies” chip read as one phrase (Figma search bar). */}
										<div className="flex min-w-0 shrink-0 items-center gap-1.5">
											<SearchTokenField
												inputId="home-sticky-search-dialog-input"
												tags={searchTags}
												onTagsChange={setSearchTags}
												inputValue={freeText}
												onInputValueChange={setFreeText}
												studios={isGameSearch ? gameStudios : browseStudios}
												streamingProviders={
													isGameSearch ? [] : browseStreamingProviders
												}
												genres={isGameSearch ? [] : suggestionGenres}
												listingKind={catalogueListingKind}
												peopleTab={isPeopleSearch || isMusicSearch}
												completionNames={completionNames}
												onCompletionChange={setTabFinishesName}
												onSubmit={commitOrSubmitDraft}
												onTabCycleListingKind={handleListingKindCycle}
												hideTags
												placeholder="Search"
												resultKeyboard={searchDialogResultKeyboard}
											/>
											{tagState.resultMode !== "lists" ? (
												<>
													{trimmedDraft.length > 0 ? (
														<span
															className="shrink-0 self-center font-normal text-[18px] text-muted-foreground leading-[21px] md:text-[18px]"
															aria-hidden
														>
															in
														</span>
													) : null}
													<SearchDialogMediaChip
														listingKind={effectiveListingKind}
														onToggle={handleListingKindCycle}
														tabIsTaken={tabFinishesName}
													/>
												</>
											) : null}
										</div>
									</div>
								</form>
								<button
									type="button"
									aria-label="Close search"
									onClick={() => beginClose()}
									className={cn(
										"absolute top-3.5 right-3.5 inline-flex size-8 items-center justify-center rounded-full bg-background text-muted-foreground",
										"[@media(hover:hover)]:hover:text-foreground",
									)}
								>
									<IconSearchDialogXmark size={16} aria-hidden />
								</button>
							</div>

							{genreCuratedTagCount >= 3 ? (
								<p className="px-2.5 pb-1 text-muted-foreground text-xs leading-relaxed">
									All tags must match.
								</p>
							) : null}

							{/* Recent searches sit on the card shell, not inside the scroll well. */}
							{isEmptyDraft && recentQueries.length > 0 ? (
								<SearchDialogRecentSearches
									entries={recentQueries}
									headingId={`${titleId}-recent-heading`}
									keyboardFocusedIndex={
										searchDialogResultKeyboardEnabled
											? keyboardResultIndex
											: null
									}
									resultIndexBase={emptyBrowseKeyboard.indexBase.recent ?? 0}
									onPick={handleRecentPick}
									onRemove={handleRecentRemove}
								/>
							) : null}

							{/* Nested canvas well under the search bar — on the raised `bg-card` shell. */}
							<div
								ref={wellRef}
								className="relative mx-2.5 mb-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] bg-background"
							>
								<SearchDialogBodyScrims
									showHeaderFade={showHeaderFade}
									showFooterFade={showFooterFade}
								/>
								<div
									ref={searchBodyScrollRef}
									data-lenis-prevent-wheel
									className="scrollbar-none flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-y-contain [-webkit-overflow-scrolling:touch]"
								>
									<div
										ref={contentRef}
										className="flex min-w-0 max-w-full shrink-0 flex-col gap-2.5 px-2.5 py-2.5"
									>
										{isEmptyDraft ? (
											<LogPlayingRow
												className="bg-card"
												onOpen={() => beginClose()}
											/>
										) : null}
										{tagState.resultMode === "lists" ? (
											<div
												className="flex flex-col"
												aria-live="polite"
												aria-busy={searchLoading}
											>
												{searchResultsStatusMessage ? (
													<span className="sr-only">
														{searchResultsStatusMessage}
													</span>
												) : null}
												{searchLoading &&
												structuredSearch.listResults.length === 0 ? (
													<SearchDialogListSkeleton />
												) : structuredSearch.listResults.length > 0 ? (
													<div className={cn(searchLoading && "opacity-55")}>
														<SearchDialogListResults
															lists={structuredSearch.listResults}
															onPick={() => beginClose()}
														/>
													</div>
												) : (
													emptyState
												)}
											</div>
										) : isMusicSearch ? (
											<SearchDialogMusic
												search={musicSearch}
												focusedIndex={keyboardResultIndex}
												indexBase={
													isEmptyDraft
														? (emptyBrowseKeyboard.indexBase.preview ?? 0)
														: 0
												}
												onPick={handleMusicPick}
												statusMessage={searchResultsStatusMessage}
												emptyState={emptyState}
											/>
										) : isEmptyDraft ? (
											<motion.div
												key={effectiveListingKind}
												className="flex flex-col gap-2.5"
												initial={searchDialogTabPaneInitial(reduceMotion)}
												animate={SEARCH_DIALOG_TAB_PANE_ANIMATE}
												transition={SEARCH_DIALOG_TAB_PANE_TRANSITION}
											>
												{emptyBrowseIsGames ? (
													<SearchDialogStudioRail
														studios={gameStudios}
														selectedStudioId={tagState.studioId}
														onSelectStudio={(id) =>
															handleStudioRailSelect(id, gameStudios)
														}
														loading={gameStudiosLoading}
														listingKind="game"
														keyboardFocusedIndex={
															searchDialogResultKeyboardEnabled
																? keyboardResultIndex
																: null
														}
														resultIndexBase={
															emptyBrowseKeyboard.indexBase.studios ?? 0
														}
													/>
												) : null}

												{showFilmBrowseRails ? (
													<SearchDialogStudioRail
														studios={browseStudios}
														selectedStudioId={tagState.studioId}
														onSelectStudio={handleStudioRailSelect}
														loading={browseStudiosLoading}
														listingKind={catalogueListingKind}
														keyboardFocusedIndex={
															searchDialogResultKeyboardEnabled
																? keyboardResultIndex
																: null
														}
														resultIndexBase={
															emptyBrowseKeyboard.indexBase.studios ?? 0
														}
													/>
												) : null}

												{showFilmBrowseRails ? (
													browseStreamingNeedsRegion ? (
														<p className="px-0.5 text-muted-foreground text-xs leading-relaxed">
															Set your watch region in{" "}
															<Link
																href="/me/settings/catalogue"
																className="font-medium text-foreground underline-offset-2 [@media(hover:hover)]:hover:underline"
																onClick={() => beginClose()}
															>
																Settings → Catalogue
															</Link>{" "}
															to browse streaming platforms.
														</p>
													) : (
														<SearchDialogStreamingRail
															providers={browseStreamingProviders}
															selectedProviderId={tagState.streamingProviderId}
															onSelectProvider={handleStreamingRailSelect}
															loading={browseStreamingLoading}
															regionIso={browseStreamingRegion}
															keyboardFocusedIndex={
																searchDialogResultKeyboardEnabled
																	? keyboardResultIndex
																	: null
															}
															resultIndexBase={
																emptyBrowseKeyboard.indexBase.streaming ?? 0
															}
														/>
													)
												) : null}

												{showFilmBrowseRails ? (
													<SearchDialogGenreRail
														genres={suggestionGenres}
														listingKind={catalogueListingKind}
														showsAdultContent={showsAdultContent}
														selectedTags={searchTags}
														onSelect={handleGenreRailSelect}
														loading={genresLoading}
														keyboardFocusedIndex={
															searchDialogResultKeyboardEnabled
																? keyboardResultIndex
																: null
														}
														resultIndexBase={
															emptyBrowseKeyboard.indexBase.genres ?? 0
														}
													/>
												) : null}

												{effectiveListingKind === "tv" ? (
													<SearchDialogShowRail
														shows={browsePreviewItems.map((item) => ({
															id: item.id,
															title: item.title,
															posterUrl: item.posterUrl,
															backdropUrl: item.backdropUrl ?? null,
															firstAirYear: item.firstAirYear ?? null,
															nsfw: item.nsfw,
														}))}
														loading={browsePreviewLoading}
														label="Popular shows"
														focusedIndex={
															searchDialogResultKeyboardEnabled
																? keyboardResultIndex
																: null
														}
														indexBase={
															emptyBrowseKeyboard.indexBase.preview ?? 0
														}
														onPick={handleCatalogSearchPick}
													/>
												) : effectiveListingKind !== "people" ? (
													browsePreviewLoading &&
													browsePreviewItems.length === 0 ? (
														<>
															<span className="sr-only">
																Loading suggestions
															</span>
															<SearchDialogPosterRail
																items={[]}
																loading
																onPick={() => undefined}
															/>
														</>
													) : (
														<SearchDialogPosterRail
															items={browsePreviewItems}
															loading={browsePreviewLoading}
															keyboardFocusedIndex={
																searchDialogResultKeyboardEnabled
																	? keyboardResultIndex
																	: null
															}
															resultIndexBase={
																emptyBrowseKeyboard.indexBase.preview ?? 0
															}
															onPick={handlePreviewPick}
															label="Popular titles"
														/>
													)
												) : null}
												{emptyBrowseIsPeople ? (
													<SearchDialogArtists
														title="Popular artists"
														artists={popularArtists.artists}
														isLoading={popularArtists.isLoading}
														focusedIndex={keyboardResultIndex}
														indexBase={
															emptyBrowseKeyboard.indexBase.popularArtists ?? 0
														}
														onSelect={(artist) =>
															handleMusicPick(`/music/artists/${artist.id}`)
														}
													/>
												) : null}
												{emptyBrowseIsPeople &&
												(popularArtists.isLoading ||
													popularArtists.artists.length > 0) ? (
													<h3 className="px-1 pt-2 font-medium text-muted-foreground text-xs">
														Popular people
													</h3>
												) : null}
												{emptyBrowseIsPeople ? (
													popularPeopleResults.length > 0 ? (
														<PeopleBrowseWall
															people={popularPeopleResults}
															label="Popular people"
															focusedIndex={keyboardResultIndex}
															indexBase={
																emptyBrowseKeyboard.indexBase.popularPeople ?? 0
															}
															onSelect={(person) =>
																handlePersonSelect(person.id, {
																	name: person.name,
																	imageUrl: person.profileUrl,
																})
															}
														/>
													) : popularPeopleLoading ? (
														<PeopleWallSkeleton isBrowse />
													) : (
														<p className="px-0.5 text-muted-foreground text-xs leading-relaxed">
															Couldn't load popular people. Search for a name
															instead.
														</p>
													)
												) : emptyBrowseIsGames ? null : (
													<>
														{popularPeopleRail}
														{!popularPeopleLoading &&
														popularPeopleRailItems.length === 0 ? (
															<p className="px-0.5 text-muted-foreground text-xs leading-relaxed">
																Couldn't load trending cast. Search for a name
																instead.
															</p>
														) : null}
													</>
												)}
											</motion.div>
										) : isPeopleSearch ? (
											<div
												className="flex flex-col gap-2.5"
												aria-live="polite"
												aria-busy={searchLoading}
											>
												{searchResultsStatusMessage ? (
													<span className="sr-only">
														{searchResultsStatusMessage}
													</span>
												) : null}
												{searchFoundNothing ? (
													emptyState
												) : (
													<SearchDialogPeopleTab
														query={freeText}
														members={memberResults}
														artists={artistResults}
														artistsLoading={artistSearch.isLoading}
														onSelectArtist={(artist) =>
															handleMusicPick(`/music/artists/${artist.id}`)
														}
														castCrew={dialogPeopleResults}
														loading={searchLoading}
														keyboardFocusedIndex={
															searchDialogResultKeyboardEnabled
																? keyboardResultIndex
																: null
														}
														onSelectMember={handleMemberSelect}
														onSelectPerson={(hit) =>
															handlePersonSelect(hit.id, {
																name: hit.name,
																imageUrl: hit.profileUrl,
															})
														}
													/>
												)}
											</div>
										) : (
											<div
												className="flex flex-col gap-2.5"
												aria-live="polite"
												aria-busy={searchLoading}
											>
												{searchResultsStatusMessage ? (
													<span className="sr-only">
														{searchResultsStatusMessage}
													</span>
												) : null}
												{selectedStudioTag ? (
													<SearchDialogSelectedStudioTile
														studioId={selectedStudioTag.id}
														name={selectedStudioTag.name}
														logoUrl={selectedStudioTag.logoUrl}
														isGameStudio={studioUsesOwnLogo(selectedStudioTag)}
													/>
												) : null}
												{isShowSearch &&
												(searchLoading || dialogSearchResults.length > 0) ? (
													<div className={cn(searchLoading && "opacity-55")}>
														<SearchDialogShowGrid
															shows={dialogSearchResults.map((hit) => ({
																id: hit.id,
																title: hit.title,
																posterUrl: hit.poster_url,
																backdropUrl: hit.backdrop_url ?? null,
																firstAirYear:
																	hit.first_air_date?.slice(0, 4) || null,
																nsfw: hit.nsfw,
															}))}
															loading={searchLoading}
															label={catalogueResultLabel}
															focusedIndex={
																searchDialogResultKeyboardEnabled
																	? keyboardResultIndex
																	: null
															}
															onPick={handleCatalogSearchPick}
														/>
													</div>
												) : null}
												{!isShowSearch &&
												searchLoading &&
												dialogSearchResults.length === 0 ? (
													<SearchDialogPosterGrid
														items={[]}
														loading
														onPick={() => undefined}
														label={catalogueResultLabel}
													/>
												) : null}
												{!isShowSearch && dialogSearchResults.length > 0 ? (
													<div className={cn(searchLoading && "opacity-55")}>
														<SearchDialogPosterGrid
															items={dialogSearchResults.map((hit) => ({
																id: hit.id,
																title: hit.title,
																posterUrl: hit.poster_url,
																listingKind: isGameSearch
																	? "game"
																	: catalogueListingKind,
																nsfw: hit.nsfw,
															}))}
															keyboardFocusedIndex={
																searchDialogResultKeyboardEnabled
																	? keyboardResultIndex
																	: null
															}
															onPick={(item) =>
																handleCatalogSearchPick(item.id)
															}
															label={catalogueResultLabel}
														/>
													</div>
												) : !searchLoading &&
													dialogSearchResults.length === 0 ? (
													emptyState
												) : null}
											</div>
										)}
									</div>
								</div>
							</div>
							<SearchDialogFooter
								resultCount={footerResultCount}
								listingKind={effectiveListingKind}
								resultMode={resultMode}
								isEmptyDraft={isEmptyDraft}
								tabFinishesName={tabFinishesName}
								studioFound={Boolean(selectedStudioTag) && !isEmptyDraft}
							/>
						</motion.div>
					) : null}
					{showSheet ? (
						<div
							ref={setCatalogSearchTooltipPortal}
							className="pointer-events-none fixed inset-0 z-20"
							aria-hidden
						/>
					) : null}
				</AnimatePresence>
			</CatalogSearchTooltipPortalProvider>
		</dialog>
	);

	// Portal keeps `position: fixed` relative to the viewport (not a scrolled app ancestor).
	if (!portalReady) return null;
	return createPortal(catalogSearchDialog, document.body);
}

/**
 * `/home` (and lobby) sticky pill — registers with the global dialog for anchored motion.
 */
/** ⌘ vs Ctrl — resolved after mount so SSR markup stays stable. */
function useCatalogSearchModKeyLabel(): string | null {
	const [label, setLabel] = useState<string | null>(null);
	useEffect(() => {
		const platform =
			(
				navigator as Navigator & {
					userAgentData?: { platform?: string };
				}
			).userAgentData?.platform ??
			navigator.platform ??
			"";
		const apple =
			/Mac|iPhone|iPod|iPad/i.test(platform) ||
			/Mac OS X/i.test(navigator.userAgent);
		setLabel(apple ? "⌘" : "Ctrl");
	}, []);
	return label;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	const tag = target.tagName;
	if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
	return target.isContentEditable;
}

/**
 * Lights each shortcut chip as Ctrl/⌘ then K is held (skips while typing in fields).
 */
function useCatalogSearchShortcutPress(enabled: boolean): {
	modPressed: boolean;
	kPressed: boolean;
} {
	const [modPressed, setModPressed] = useState(false);
	const [kPressed, setKPressed] = useState(false);

	useEffect(() => {
		if (!enabled) {
			setModPressed(false);
			setKPressed(false);
			return;
		}

		const onKeyDown = (event: KeyboardEvent) => {
			if (isEditableKeyboardTarget(event.target)) {
				setModPressed(false);
				setKPressed(false);
				return;
			}
			if (event.key === "Control" || event.key === "Meta") {
				setModPressed(true);
			}
			if (event.ctrlKey || event.metaKey) {
				setModPressed(true);
			}
			if (event.code === "KeyK" && !event.repeat) {
				setKPressed(true);
			}
		};

		const onKeyUp = (event: KeyboardEvent) => {
			if (event.code === "KeyK") {
				setKPressed(false);
			}
			if (event.key === "Control" || event.key === "Meta") {
				setModPressed(event.ctrlKey || event.metaKey);
			} else if (!(event.ctrlKey || event.metaKey)) {
				setModPressed(false);
			}
		};

		const clear = () => {
			setModPressed(false);
			setKPressed(false);
		};

		window.addEventListener("keydown", onKeyDown);
		window.addEventListener("keyup", onKeyUp);
		window.addEventListener("blur", clear);
		document.addEventListener("visibilitychange", clear);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("keyup", onKeyUp);
			window.removeEventListener("blur", clear);
			document.removeEventListener("visibilitychange", clear);
		};
	}, [enabled]);

	return { modPressed, kPressed };
}

export function HomeStickySearch() {
	const router = useRouter();
	const pathname = usePathname() ?? "";
	const searchParams = useSearchParams();
	const triggerRef = useRef<HTMLDivElement>(null);
	const clearSlotRef = useRef<HTMLSpanElement>(null);
	const clearMirrorRef = useRef<HTMLDivElement>(null);
	const clearPlaceholderRef = useRef<HTMLDivElement>(null);
	const clearGlowRef = useRef<HTMLDivElement>(null);
	const clearDissolveCancelRef = useRef<(() => void) | null>(null);
	const clearingRef = useRef(false);
	const [isClearing, setIsClearing] = useState(false);
	const reduceMotion = useReducedMotion();
	const { theme, resolvedTheme } = useTheme();
	const [themeReady, setThemeReady] = useState(false);
	const modKeyLabel = useCatalogSearchModKeyLabel();
	const requestOpen = useCatalogSearchDialog((s) => s.requestOpen);
	const setHomeTriggerEl = useCatalogSearchDialog((s) => s.setHomeTriggerEl);
	const { dialogOpen, showSheet } = useCatalogSearchDialog((s) => s.shellUi);

	const onHome = pathname === "/home" || pathname.endsWith("/home");
	const browse = parseHomeBrowseSurface(searchParams.get("browse"));
	const catalogueBrowse = browse === "tv" ? "tv" : "movies";
	const searchRaw = searchParams.get("search")?.trim() ?? "";
	const committedSearchActive =
		onHome && isHomeCatalogueSearchActive(searchParams, catalogueBrowse);

	const shortcutHintsVisible =
		Boolean(modKeyLabel) &&
		!committedSearchActive &&
		!dialogOpen &&
		!isClearing;
	const { modPressed, kPressed } =
		useCatalogSearchShortcutPress(shortcutHintsVisible);

	const needsSummaryMetadata = committedSearchActive || isClearing;

	const {
		studios,
		loading: studiosLoading,
		loaded: studiosLoaded,
	} = useSearchDialogStudios(needsSummaryMetadata);
	const {
		providers: summaryStreamingProviders,
		loading: summaryStreamingLoading,
		loaded: summaryStreamingLoaded,
	} = useSearchDialogStreamingProviders(needsSummaryMetadata);
	const catalogTmdbLanguage = useCatalogTmdbLanguage(needsSummaryMetadata);
	const {
		movieGenres,
		tvGenres,
		loading: genresLoading,
	} = useSearchDialogGenres(needsSummaryMetadata, catalogTmdbLanguage);

	const committedSearchDisplay = useMemo(() => {
		if ((!committedSearchActive && !isClearing) || !searchRaw) return null;
		const hasStableStudioId = /studio:\d+/i.test(searchRaw);
		const hasStableStreamingId =
			committedSearchHasStableStreamingIdToken(searchRaw);
		const metadataPending =
			genresLoading ||
			(!hasStableStudioId && (studiosLoading || !studiosLoaded)) ||
			(!hasStableStreamingId &&
				(summaryStreamingLoading || !summaryStreamingLoaded));
		if (metadataPending) {
			return {
				tags: [] as SearchTag[],
				freeText: formatCommittedSearchSummary([], searchRaw) || searchRaw,
				loading: true,
			};
		}
		return {
			...parseHomeCatalogueSearchParam(searchRaw, studios, {
				movieGenres,
				tvGenres,
				streamingProviders: summaryStreamingProviders,
			}),
			loading: false,
		};
	}, [
		committedSearchActive,
		genresLoading,
		isClearing,
		movieGenres,
		searchRaw,
		studios,
		studiosLoaded,
		studiosLoading,
		summaryStreamingLoaded,
		summaryStreamingLoading,
		summaryStreamingProviders,
		tvGenres,
	]);

	// Flattened label for the dissolve mirror (pills stay as resting UI).
	const clearMirrorText = useMemo(() => {
		if (!committedSearchDisplay) return searchRaw;
		return (
			formatCommittedSearchSummary(
				committedSearchDisplay.tags,
				committedSearchDisplay.freeText,
				80,
			) ||
			committedSearchDisplay.freeText ||
			searchRaw
		);
	}, [committedSearchDisplay, searchRaw]);

	const activeAppTheme = resolveAppTheme(
		themeReady && theme !== undefined
			? (resolvedTheme ?? theme)
			: DEFAULT_APP_THEME_CLASS,
	);
	const clearDissolveIsDark = !isAppThemeLight(activeAppTheme);

	// `next-themes` resolves from localStorage after hydration — keep BorderBeam colors
	// on the SSR default until then so inline `<style>` tags match server markup.
	useEffect(() => {
		setThemeReady(true);
	}, []);

	const borderBeamColorVariant = appThemeSearchBorderBeamColor(activeAppTheme);

	useEffect(() => {
		setHomeTriggerEl(triggerRef.current);
		return () => setHomeTriggerEl(null);
	}, [setHomeTriggerEl]);

	// Drop in-flight dissolve if the pill unmounts mid-clear.
	useEffect(() => {
		return () => {
			clearDissolveCancelRef.current?.();
			clearDissolveCancelRef.current = null;
			clearingRef.current = false;
		};
	}, []);

	// Hold `.is-clearing` until the URL actually drops `?search=` (avoids pill flash).
	useEffect(() => {
		if (isClearing && !committedSearchActive) {
			setIsClearing(false);
		}
	}, [committedSearchActive, isClearing]);

	const handleOpen = useCallback(() => {
		if (clearingRef.current) return;
		const trigger = triggerRef.current;
		if (!trigger) return;
		requestOpen(trigger.getBoundingClientRect());
	}, [requestOpen]);

	const navigateClearSearch = useCallback(() => {
		const persisted = readHomeLobbyPersisted();
		router.replace(
			buildHomeCatalogueSearchClearHref(catalogueBrowse, persisted),
		);
	}, [router, catalogueBrowse]);

	const handleClearSearch = useCallback(
		(event: MouseEvent<HTMLButtonElement>) => {
			event.preventDefault();
			event.stopPropagation();
			if (clearingRef.current) return;

			const wrap = clearSlotRef.current;
			const mirror = clearMirrorRef.current;
			const placeholder = clearPlaceholderRef.current;
			const glow = clearGlowRef.current;

			// Instant clear when reduced motion or dissolve DOM is missing.
			if (
				reduceMotion ||
				!wrap ||
				!mirror ||
				!placeholder ||
				!glow ||
				!clearMirrorText.trim()
			) {
				navigateClearSearch();
				return;
			}

			clearingRef.current = true;
			flushSync(() => {
				setIsClearing(true);
			});

			const handle = runInputClearDissolve(
				{
					wrap,
					mirror,
					placeholder,
					glow,
					fontSource: mirror,
				},
				{
					text: clearMirrorText,
					isDark: clearDissolveIsDark,
					reducedMotion: false,
					onComplete: () => {
						clearDissolveCancelRef.current = null;
						clearingRef.current = false;
						// Keep React `isClearing` until `committedSearchActive` flips false.
						navigateClearSearch();
					},
				},
			);
			clearDissolveCancelRef.current = handle.cancel;
		},
		[clearDissolveIsDark, clearMirrorText, navigateClearSearch, reduceMotion],
	);

	const showCommittedChrome = Boolean(committedSearchDisplay) || isClearing;
	const showClearButton = committedSearchActive || isClearing;

	return (
		/* Animated border trace on the catalog search pill (border-beam). */
		<BorderBeam
			size="line"
			theme="auto"
			colorVariant={borderBeamColorVariant}
			borderRadius={9999}
			active={!reduceMotion}
			strength={2.4}
			className="w-full min-w-0 max-w-full"
		>
			<motion.div
				ref={triggerRef}
				layout={false}
				className={cn(
					// Keep the original single-row shell (`px-5 py-3`) — nested buttons must not add min-height.
					"flex w-full min-w-0 items-center rounded-full bg-card py-3 pl-5",
					showClearButton ? "gap-1 pr-3" : "gap-2 pr-5",
				)}
				animate={
					reduceMotion
						? { scale: 1 }
						: {
								scale: showSheet ? 1.05 : dialogOpen ? 0.98 : 1,
							}
				}
				transition={
					reduceMotion
						? { duration: 0 }
						: {
								type: "spring",
								stiffness: 420,
								damping: 26,
								mass: 0.55,
							}
				}
			>
				<button
					type="button"
					onClick={handleOpen}
					className={cn(
						"flex min-h-0 min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left",
						"origin-center outline-none focus-visible:outline-none",
					)}
					aria-haspopup="dialog"
					aria-expanded={dialogOpen}
					aria-controls={CATALOG_SEARCH_DIALOG_ID}
					aria-keyshortcuts="Meta+K Control+K"
					aria-label={
						modKeyLabel
							? `Search catalogue (${modKeyLabel}+K)`
							: "Search catalogue"
					}
				>
					<IconSearchDialogMagnifier
						size={18}
						className="shrink-0 text-muted-foreground"
						aria-hidden
					/>
					{/* transitions.dev clear dissolve slot — mirror/placeholder/glow over live pills. */}
					<span
						ref={clearSlotRef}
						className={cn(
							"t-clear home-sticky-search-clear flex min-h-0 min-w-0 flex-1 items-center",
							showCommittedChrome && "has-value",
							isClearing && "is-clearing",
						)}
					>
						<span className="t-clear-live flex min-h-0 min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-hidden">
							{committedSearchDisplay ? (
								<>
									{committedSearchDisplay.tags.map((tag) => (
										<SearchTagPill
											key={searchTagKey(tag)}
											tag={tag}
											variant="display"
											density="compact"
										/>
									))}
									{committedSearchDisplay.freeText ? (
										<span
											className={cn(
												"min-w-0 truncate text-base leading-none md:text-sm",
												committedSearchDisplay.loading ||
													committedSearchDisplay.tags.length === 0
													? "font-medium text-foreground"
													: "text-foreground/90",
											)}
										>
											{committedSearchDisplay.freeText}
										</span>
									) : null}
								</>
							) : (
								<span className="min-w-0 flex-1 truncate text-base text-muted-foreground md:text-sm">
									Films, TV, @people, lists…
								</span>
							)}
						</span>
						<div
							ref={clearMirrorRef}
							className="t-clear-mirror truncate font-medium text-base text-foreground leading-none md:text-sm"
							aria-hidden
						/>
						<div
							ref={clearPlaceholderRef}
							className="t-clear-placeholder min-w-0 truncate text-base text-muted-foreground md:text-sm"
							aria-hidden
						>
							Films, TV, @people, lists…
						</div>
						<div ref={clearGlowRef} className="t-clear-glow" aria-hidden />
					</span>
					{/* Shortcut hint — desktop only; cleared when a committed search shows the X. */}
					{shortcutHintsVisible ? (
						<span
							className="pointer-events-none hidden shrink-0 items-center gap-1 sm:inline-flex"
							aria-hidden
						>
							{/* Fully rounded chips — light up as each key is held. */}
							<kbd
								className={cn(
									"rounded-full px-2.5 py-1 font-medium text-[10px] tabular-nums transition-[color,background-color] duration-150",
									modPressed
										? "bg-foreground/15 text-foreground"
										: "bg-background text-muted-foreground",
								)}
							>
								{modKeyLabel}
							</kbd>
							<kbd
								className={cn(
									"rounded-full px-2.5 py-1 font-medium text-[10px] tabular-nums transition-[color,background-color] duration-150",
									kPressed
										? "bg-foreground/15 text-foreground"
										: "bg-background text-muted-foreground",
								)}
							>
								K
							</kbd>
						</span>
					) : null}
				</button>
				{showClearButton ? (
					<button
						type="button"
						aria-label="Clear search"
						className={cn(
							// Compact icon control — avoid `size-9` which stretched the pill taller than `py-3`.
							"t-clear-btn relative inline-flex shrink-0 rounded-full p-1 text-muted-foreground",
							"[@media(hover:hover)]:hover:bg-background [@media(hover:hover)]:hover:text-foreground",
						)}
						onMouseDown={(event) => event.stopPropagation()}
						onClick={handleClearSearch}
					>
						<IconSearchDialogXmark size={16} aria-hidden />
					</button>
				) : null}
			</motion.div>
		</BorderBeam>
	);
}
