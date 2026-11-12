import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import { QuotesLobbyFallback } from "@/components/quotes/quotes-lobby-fallback";
import { QuotesPatronLobbyShell } from "@/components/quotes/quotes-patron-lobby-shell";
import { SavedSectionToolbar } from "@/components/saved/saved-section-toolbar";
import { SavedWatchlistMediaChips } from "@/components/saved/saved-watchlist-media-chips";
import { SavedWishlistGrid } from "@/components/saved/saved-wishlist-grid";
import { WatchlistLobbyCatalogue } from "@/components/watchlist/watchlist-lobby-catalogue";
import { WatchlistLobbyFallback } from "@/components/watchlist/watchlist-lobby-fallback";
import { WatchlistLobbyTopRsc } from "@/components/watchlist/watchlist-lobby-top-rsc";
import { WatchlistPatronLobbyShell } from "@/components/watchlist/watchlist-patron-lobby-shell";
import { WatchlistProvidersCatalogRsc } from "@/components/watchlist/watchlist-providers-catalog-rsc";
import { WatchlistTonightHeroSkeleton } from "@/components/watchlist/watchlist-tonight-hero-skeleton";
import { authServer } from "@/lib/auth-server";
import type { MeProfile } from "@/lib/fetch-me-profile";
import { fetchMyWatchlistServer } from "@/lib/fetch-my-watchlist-server";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";
import { parseSavedSection } from "@/lib/saved-page";
import { serverApi } from "@/lib/server-api";
import {
	parseWatchlistLobbyOrder,
	type WatchlistLobbyOrder,
} from "@/lib/watchlist-lobby-order";
import { parseWatchlistProviderIds } from "@/lib/watchlist-provider-filter";

import QuotesSavedBody from "./saved-quotes-body";

export const metadata: Metadata = { title: "Saved" };
export const dynamic = "force-dynamic";

type SavedWatchMedia = "all" | "movie" | "tv";

function parseSavedWatchMedia(raw: string | undefined): SavedWatchMedia {
	if (raw === "movie" || raw === "tv") return raw;
	return "all";
}

async function SavedChrome() {
	const session = await authServer();
	const api = await serverApi();
	const profileRes = session
		? await api.api.profiles.me.get().catch(() => ({ data: null }))
		: { data: null };
	const profileData = profileRes.data as Exclude<MeProfile, null> | null;
	const stickyUser = buildPatronNavUserOrNull(session, profileData);
	return (
		<Suspense fallback={<LobbyStickyChromeFallback />}>
			<HomeStickyChrome user={stickyUser} />
		</Suspense>
	);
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
	const payload = await fetchMyWatchlistServer({ order, providers });
	const seeds =
		watchMedia === "all"
			? payload.seeds
			: payload.seeds.filter(
					(row) => (row.listingKind ?? "movie") === watchMedia,
				);
	return (
		<WatchlistLobbyCatalogue
			key={`${order}:${providers.join(",")}:${watchMedia}`}
			order={order}
			providers={providers}
			seeds={seeds}
			totalPages={payload.totalPages}
			totalResults={seeds.length}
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

	return (
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<SavedChrome />

			<div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-4 pb-8">
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<SavedSectionToolbar />
					{section === "watchlist" ? <SavedWatchlistMediaChips /> : null}
				</div>

				{section === "watchlist" ? (
					<WatchlistPatronLobbyShell
						top={
							<Suspense fallback={<WatchlistTonightHeroSkeleton />}>
								<WatchlistLobbyTopRsc />
							</Suspense>
						}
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
				) : null}

				{section === "wishlist" ? (
					<section className="rounded-3xl bg-card p-4 sm:p-6">
						<SavedWishlistGrid />
					</section>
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
