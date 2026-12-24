"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";

import { useLobbyNavigation } from "@/components/lobby/lobby-navigation-provider";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import {
	type HomeBrowseSurface,
	parseHomeBrowseSurface,
} from "@/lib/home-browse-surface";
import { buildBrowseSurfaceNavigateHref } from "@/lib/home-browse-surface-nav";
import {
	buildCatalogueMediaHref,
	type HomeCatalogueMedia,
} from "@/lib/home-catalogue-media";
import { HOME_CATALOGUE_SEARCH_PARAM } from "@/lib/home-catalogue-search-param";
import { HOME_LOBBY_CHIP_TRACK_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import {
	emptyHomeLobbyPersisted,
	mergePersistFromHomeUrl,
	readHomeLobbyPersisted,
} from "@/lib/home-lobby-persist";
import { lobbyReturnNavigateOptions } from "@/lib/listing-hero-transition";

interface HomeBrowseSurfaceContextValue {
	/** Optimistic or settled browse rail — drives the sliding pill. */
	activeBrowse: HomeBrowseSurface;
	/** Browse rail from the URL (post-navigation). */
	urlBrowse: HomeBrowseSurface;
	selectBrowseSurface: (next: HomeBrowseSurface) => void;
	/**
	 * Films / Shows on the catalogue filter row. Restores that side's own
	 * persisted chips instead of copying the current sort across.
	 */
	selectCatalogueMedia: (media: HomeCatalogueMedia) => void;
	prefetchBrowseSurface: (next: HomeBrowseSurface) => void;
}

const HomeBrowseSurfaceContext =
	createContext<HomeBrowseSurfaceContextValue | null>(null);

export function HomeBrowseSurfaceProvider({
	children,
}: {
	children: ReactNode;
}) {
	const pathname = usePathname();
	const router = useRouter();
	const searchParams = useSearchParams();
	const { navigate } = useLobbyNavigation();
	const isHomeLobby = pathname === "/home" || pathname.startsWith("/home/");
	const urlBrowse = parseHomeBrowseSurface(searchParams.get("browse"));
	const [pendingBrowse, setPendingBrowse] = useState<HomeBrowseSurface | null>(
		null,
	);

	useEffect(() => {
		if (pendingBrowse != null && pendingBrowse === urlBrowse) {
			setPendingBrowse(null);
		}
	}, [pendingBrowse, urlBrowse]);

	const activeBrowse = pendingBrowse ?? urlBrowse;

	const selectBrowseSurface = useCallback(
		(next: HomeBrowseSurface) => {
			const href = buildBrowseSurfaceNavigateHref(next, {
				isHomeLobby,
				currentParams: new URLSearchParams(searchParams.toString()),
			});

			if (!isHomeLobby) {
				// Cross-route (/diary → /home) — push, not replace.
				router.push(href, lobbyReturnNavigateOptions());
				return;
			}

			if (
				next === activeBrowse &&
				pendingBrowse == null &&
				!searchParams.get(HOME_CATALOGUE_SEARCH_PARAM)?.trim()
			) {
				return;
			}

			setPendingBrowse(next);
			navigate(href);
		},
		[activeBrowse, isHomeLobby, navigate, pendingBrowse, router, searchParams],
	);

	const selectCatalogueMedia = useCallback(
		(media: HomeCatalogueMedia) => {
			const next: HomeBrowseSurface = media === "shows" ? "tv" : "movies";
			const currentParams = new URLSearchParams(searchParams.toString());

			// Write the URL we are leaving into its slot before reading the other side.
			if (isHomeLobby) {
				mergePersistFromHomeUrl(urlBrowse, currentParams);
			}

			const persisted = readHomeLobbyPersisted() ?? emptyHomeLobbyPersisted();
			const href = buildCatalogueMediaHref(media, persisted);

			if (!isHomeLobby) {
				router.push(href, lobbyReturnNavigateOptions());
				return;
			}

			// Same side, no committed search — the chips are already showing.
			if (
				next === activeBrowse &&
				!currentParams.get(HOME_CATALOGUE_SEARCH_PARAM)?.trim()
			) {
				return;
			}

			// Empty films is bare `/home`. Record that side before navigating so the
			// lobby cookie and session restore do not send the patron back.
			if (href === "/home") {
				mergePersistFromHomeUrl(next, new URLSearchParams());
			}

			setPendingBrowse(next);
			navigate(href);
		},
		[activeBrowse, isHomeLobby, navigate, router, searchParams, urlBrowse],
	);

	const prefetchBrowseSurface = useCallback(
		(next: HomeBrowseSurface) => {
			// Same href `selectBrowseSurface` pushes — also off `/home` (detail,
			// diary), so the lobby shell is warm before the click.
			const href = buildBrowseSurfaceNavigateHref(next, {
				isHomeLobby,
				currentParams: new URLSearchParams(searchParams.toString()),
			});
			router.prefetch(href);
		},
		[isHomeLobby, router, searchParams],
	);

	// Warm Community RSC while the patron is still on Movies/TV — skip when already there.
	useEffect(() => {
		if (!isHomeLobby || urlBrowse === "community") return;

		const idleWindow = window as Window & {
			requestIdleCallback?: (
				callback: () => void,
				options?: { timeout?: number },
			) => number;
			cancelIdleCallback?: (id: number) => void;
		};

		const runPrefetch = () => prefetchBrowseSurface("community");

		if (typeof idleWindow.requestIdleCallback === "function") {
			const idleId = idleWindow.requestIdleCallback(runPrefetch, {
				timeout: 4000,
			});
			return () => idleWindow.cancelIdleCallback?.(idleId);
		}

		const timeoutId = window.setTimeout(runPrefetch, 1500);
		return () => window.clearTimeout(timeoutId);
	}, [isHomeLobby, urlBrowse, prefetchBrowseSurface]);

	const value = useMemo(
		(): HomeBrowseSurfaceContextValue => ({
			activeBrowse,
			urlBrowse,
			selectBrowseSurface,
			selectCatalogueMedia,
			prefetchBrowseSurface,
		}),
		[
			activeBrowse,
			urlBrowse,
			selectBrowseSurface,
			selectCatalogueMedia,
			prefetchBrowseSurface,
		],
	);

	return (
		<HomeBrowseSurfaceContext.Provider value={value}>
			{children}
		</HomeBrowseSurfaceContext.Provider>
	);
}

export function useHomeBrowseSurface(): HomeBrowseSurfaceContextValue {
	const ctx = useContext(HomeBrowseSurfaceContext);
	if (ctx == null) {
		throw new Error(
			"useHomeBrowseSurface must be used within HomeBrowseSurfaceProvider",
		);
	}
	return ctx;
}

/** Diary/lists/watchlist chrome — falls back to legacy `router.push` when outside `/home` root. */
export function useHomeBrowseSurfaceOptional(): HomeBrowseSurfaceContextValue | null {
	return useContext(HomeBrowseSurfaceContext);
}

/**
 * Films / Shows on the catalogue filter row. Client-only so the server page
 * can render it without calling `useHomeBrowseSurface`.
 * Pass distinct `layoutId` when two instances exist in the tree (leading vs
 * centered) so the sliding indicator does not share one Motion layout id.
 */
export function HomeCatalogueMediaPill({
	layoutId = "home-catalogue-media-pill",
}: {
	layoutId?: string;
} = {}) {
	const { activeBrowse, selectCatalogueMedia } = useHomeBrowseSurface();
	const value: HomeCatalogueMedia = activeBrowse === "tv" ? "shows" : "films";

	return (
		<SegmentedPillToolbar
			layoutId={layoutId}
			aria-label="Films or shows"
			value={value}
			onChange={selectCatalogueMedia}
			options={[
				{ id: "films", label: "Films" },
				{ id: "shows", label: "Shows" },
			]}
			compact
			className={`${HOME_LOBBY_CHIP_TRACK_CLASSNAME} shrink-0 flex-nowrap`}
		/>
	);
}
