"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import {
	LobbyNavigationProvider,
	useLobbyNavigation,
} from "@/components/lobby/lobby-navigation-provider";
import { WatchlistLobbyFallback } from "@/components/watchlist/watchlist-lobby-fallback";
import { WatchlistLobbyFilterRow } from "@/components/watchlist/watchlist-lobby-filter-row";
import {
	useWatchlistLobbyParams,
	WatchlistLobbyParamsProvider,
} from "@/components/watchlist/watchlist-lobby-params-context";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { HOME_TASTE_HERO_FILTER_ROW_STACK_CLASSNAME } from "@/lib/home-taste-hero-layout";
import { watchlistOrderGridIsStale } from "@/lib/watchlist-lobby-order";

/**
 * Client `/watchlist` chrome — order chips + streamed poster grid.
 * Search lives in sticky chrome / mobile tab bar — no redundant filters rail here.
 */
export function WatchlistPatronLobbyShell({
	top,
	toolbar,
	providerChrome,
	children,
}: {
	/** Tonight hero — lives inside the lobby card so media bleed cannot paint over sticky chrome. */
	top?: ReactNode;
	/**
	 * Optional Saved pills (Watchlist · Wishlist · Quotes). First row of this
	 * card, above the hero, so `/saved` can fill the shell like `/home`.
	 */
	toolbar?: ReactNode;
	/** Platform row + composite pill — streamed beside the filter row from layout. */
	providerChrome?: ReactNode;
	children: ReactNode;
}) {
	return (
		<LobbyNavigationProvider>
			<WatchlistLobbyParamsProvider>
				<section
					className={cn(
						HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
						// Visible so catalogue poster lift/scale is not clipped; tonight
						// media self-rounds via `HOME_TASTE_HERO_SHELL_MEDIA_CLASSNAME`.
						"relative overflow-visible",
					)}
				>
					{toolbar ? (
						// Solid floor so the hero's `-top-4` media bleed cannot cover the pills.
						<div className="relative z-20 shrink-0 bg-card pb-4">{toolbar}</div>
					) : null}
					{top ? (
						// Visible overflow so the hero media can bleed through `p-4` to the card edges.
						<div className="relative z-0 min-w-0 shrink-0 overflow-visible">
							{top}
						</div>
					) : null}
					<div
						className={cn(
							"relative z-10 flex shrink-0 flex-col",
							HOME_TASTE_HERO_FILTER_ROW_STACK_CLASSNAME,
						)}
					>
						<WatchlistLobbyFilterRow />
						{providerChrome}
					</div>
					<WatchlistLobbyGridSlot>{children}</WatchlistLobbyGridSlot>
				</section>
			</WatchlistLobbyParamsProvider>
		</LobbyNavigationProvider>
	);
}

/**
 * Chip taps use `startTransition`, which can unhide the previous wall before
 * `PopularMoviesInfinite` applies the new seeds (that reset is an effect).
 * Keep the shimmer up until the mounted RSC sort matches the chip.
 * Poster hover lift uses `CATALOGUE_POSTER_HOVER_LIFT_GUTTER_CLASSNAME` on the grid — not extra slot padding.
 */
function WatchlistLobbyGridSlot({ children }: { children: ReactNode }) {
	const { isPending } = useLobbyNavigation();
	const { order, seedOrder } = useWatchlistLobbyParams();
	const showFallback = isPending || watchlistOrderGridIsStale(order, seedOrder);
	return (
		<div
			aria-busy={showFallback}
			className="relative z-[11] flex min-h-0 min-w-0 flex-1 flex-col overflow-visible"
		>
			{/* Keep the page Suspense mounted so `startTransition` can finish the RSC. */}
			<div
				className={
					showFallback ? "hidden" : "flex min-h-0 min-w-0 flex-1 flex-col"
				}
			>
				{children}
			</div>
			{showFallback ? <WatchlistLobbyFallback /> : null}
		</div>
	);
}
