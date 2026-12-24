import { cn } from "@still/ui/lib/utils";
import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import { ListsLobbySectionRsc } from "@/components/list/lists-lobby-section-rsc";
import { SavedAlbumsGrid } from "@/components/music/saved-albums-grid";
import { QuotesLobbyFallback } from "@/components/quotes/quotes-lobby-fallback";
import { QuotesPatronLobbyShell } from "@/components/quotes/quotes-patron-lobby-shell";
import { SavedSectionToolbar } from "@/components/saved/saved-section-toolbar";
import { SavedWatchlistMediaChips } from "@/components/saved/saved-watchlist-media-chips";
import { SavedWishlistGrid } from "@/components/saved/saved-wishlist-grid";
import { WatchlistLobbyCatalogue } from "@/components/watchlist/watchlist-lobby-catalogue";
import { WatchlistLobbyFallback } from "@/components/watchlist/watchlist-lobby-fallback";
import {
	WatchlistLobbyTopCardsFallback,
	WatchlistLobbyTopCardsRsc,
} from "@/components/watchlist/watchlist-lobby-top-rsc";
import { WatchlistPatronLobbyShell } from "@/components/watchlist/watchlist-patron-lobby-shell";
import { WatchlistProvidersCatalogRsc } from "@/components/watchlist/watchlist-providers-catalog-rsc";

import { authServer } from "@/lib/auth-server";
import type { MeProfile } from "@/lib/fetch-me-profile";
import { fetchMyWatchlistServer } from "@/lib/fetch-my-watchlist-server";
import {
	HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
	HOME_MOVIE_LOBBY_STACK_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import { parseListsLobbyKind } from "@/lib/lists-lobby-kind";
import { parseListsLobbyOrder } from "@/lib/lists-lobby-order";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";
import { readCatalogMonochromePeersOnHoverPref } from "@/lib/profile-preferences";
import { parseSavedSection } from "@/lib/saved-page";
import { serverApi } from "@/lib/server-api";
import {
	parseWatchlistLobbyOrder,
	type WatchlistLobbyOrder,
} from "@/lib/watchlist-lobby-order";
import { parseWatchlistProviderIds } from "@/lib/watchlist-provider-filter";

import { GamesLobbyTop } from "../games/games-lobby-top";
import QuotesSavedBody from "./saved-quotes-body";

export const metadata: Metadata = { title: "Saved" };

type SavedWatchMedia = "all" | "movie" | "tv";

function parseSavedWatchMedia(raw: string | undefined): SavedWatchMedia {
	if (raw === "movie" || raw === "tv") return raw;
	return "all";
}

async function SavedWatchlistData({
	order,
	providers,
	watchMedia,
}: {
	order: WatchlistLobbyOrder;
	providers: readonly number[];
	watchMedia: SavedWatchMedia;
}) {
	const payload = await fetchMyWatchlistServer({
		order,
		providers,
		watchMedia,
	});
	return (
		<WatchlistLobbyCatalogue
			key={`${order}:${providers.join(",")}:${watchMedia}`}
			order={order}
			providers={providers}
			watchMedia={watchMedia}
			seeds={payload.seeds}
			totalPages={payload.totalPages}
			totalResults={payload.totalResults}
			needsRegion={payload.needsRegion}
			region={payload.region}
			failed={payload.failed}
		/>
	);
}

export default async function SavedPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | undefined>>;
}) {
	const sp = await searchParams;
	const section = parseSavedSection(sp.section);
	const watchMedia = parseSavedWatchMedia(sp.watchMedia);

	const session = await authServer();
	const api = session ? await serverApi() : null;
	const profileRes = api
		? await api.api.profiles.me.get().catch(() => ({ data: null }))
		: { data: null };
	const profileData = profileRes.data as Exclude<MeProfile, null> | null;
	const stickyUser = buildPatronNavUserOrNull(session, profileData);

	// Saved pills sit on the canvas above every section's cards (same spot on each).
	const sectionBar = (
		<div className="relative z-10 flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
			<SavedSectionToolbar />
			{section === "watchlist" ? <SavedWatchlistMediaChips /> : null}
		</div>
	);

	return (
		// Same shell fill as `/home` and `/lists`: chrome, then the lobby cards.
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<Suspense fallback={<LobbyStickyChromeFallback />}>
				<HomeStickyChrome user={stickyUser} />
			</Suspense>

			<div className={cn(HOME_MOVIE_LOBBY_STACK_CLASSNAME, "flex-1")}>
				{sectionBar}

				{section === "watchlist" ? (
					<>
						<Suspense fallback={<WatchlistLobbyTopCardsFallback />}>
							<WatchlistLobbyTopCardsRsc />
						</Suspense>
						<WatchlistPatronLobbyShell
							providerChrome={
								<Suspense fallback={null}>
									<WatchlistProvidersCatalogRsc />
								</Suspense>
							}
						>
							<Suspense
								fallback={<WatchlistLobbyFallback />}
								key={`${sp.order ?? ""}-${sp.providers ?? ""}-${watchMedia}`}
							>
								<SavedWatchlistData
									order={parseWatchlistLobbyOrder(sp.order)}
									providers={parseWatchlistProviderIds(sp.providers)}
									watchMedia={watchMedia}
								/>
							</Suspense>
						</WatchlistPatronLobbyShell>
					</>
				) : null}

				{section === "wishlist" ? (
					<>
						{/* Same top as `/games`: daily pick hero card, then the Playing card. */}
						<GamesLobbyTop signedIn={Boolean(session)} />
						<section
							className={cn(
								HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
								"overflow-visible",
							)}
						>
							<SavedWishlistGrid />
						</section>
					</>
				) : null}

				{section === "listen-later" ? (
					<section
						className={cn(
							HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
							"flex flex-1 flex-col overflow-visible",
						)}
					>
						<SavedAlbumsGrid />
					</section>
				) : null}

				{section === "lists" ? (
					<ListsLobbySectionRsc
						signedIn={Boolean(session)}
						order={parseListsLobbyOrder(sp.order)}
						kind={parseListsLobbyKind(sp.kind)}
						monochromePeersOnHover={readCatalogMonochromePeersOnHoverPref(
							profileData?.preferences ?? null,
						)}
					/>
				) : null}

				{section === "quotes" ? (
					<QuotesPatronLobbyShell>
						<Suspense
							fallback={<QuotesLobbyFallback />}
							key={`${sp.view ?? ""}-${sp.kind ?? ""}-${sp.status ?? ""}`}
						>
							<QuotesSavedBody searchParams={sp} />
						</Suspense>
					</QuotesPatronLobbyShell>
				) : null}
			</div>
		</div>
	);
}
