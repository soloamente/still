"use client";

import { cn } from "@still/ui/lib/utils";
import { Gamepad2, ListMusic, Loader2 } from "lucide-react";
import { useCallback } from "react";

import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { HomeCatalogueSearchGridSkeleton } from "@/components/home/home-catalogue-search-infinite";
import { MoviePoster } from "@/components/movie/movie-poster";
import { ProfileListsPanel } from "@/components/profile/profile-lists-panel";
import { ProfileReviewsInfinitePanel } from "@/components/profile/profile-reviews-infinite-panel";
import { ProfileSocialEmpty } from "@/components/profile/profile-social-empty";
import { SavedWishlistGrid } from "@/components/saved/saved-wishlist-grid";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import {
	fetchProfileGameLogs,
	type ProfileGameLogRow,
} from "@/lib/fetch-profile-games-client";
import { gameLogCaption } from "@/lib/game-log-caption";
import {
	HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
	HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import type { ListBoardRow } from "@/lib/list-board-row";
import { isTopStoredLogRating } from "@/lib/log-rating";
import type {
	ProfileGamesOrder,
	ProfileGamesState,
	ProfileGamesStatus,
	ProfileGamesTab,
} from "@/lib/profile-category";
import { useInfinitePager } from "@/lib/use-infinite-pager";

const ORDER_CHIPS: readonly { id: ProfileGamesOrder; label: string }[] = [
	{ id: "latest", label: "Latest" },
	{ id: "earliest", label: "Earliest" },
	{ id: "title", label: "By title" },
];

const STATUS_CHIPS: readonly { id: ProfileGamesStatus; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "playing", label: "Playing" },
	{ id: "finished", label: "Finished" },
	{ id: "dropped", label: "Dropped" },
];

const TAB_LABEL: Record<ProfileGamesTab, string> = {
	// The played / finished shelf — "Games" would repeat the category name.
	games: "Library",
	reviews: "Reviews",
	lists: "Lists",
	wishlist: "Wishlist",
};

export interface ProfileGameCounts {
	games: number;
	reviews: number;
}

const NO_GAME_SEEDS: ProfileGameLogRow[] = [];

function ProfileGameLogsGrid({
	handle,
	order,
	status,
	monochromePeersOnHover,
	hasAnyGames,
}: {
	handle: string;
	order: ProfileGamesOrder;
	status: ProfileGamesStatus;
	monochromePeersOnHover: boolean;
	hasAnyGames: boolean;
}) {
	const loadMore = useCallback(
		async (page: number, signal: AbortSignal) => {
			const res = await fetchProfileGameLogs(handle, {
				order,
				status,
				page,
				signal,
			});
			if ("error" in res) return { error: true as const };
			return {
				items: res.results,
				nextCursor: page < res.total_pages ? page + 1 : null,
			};
		},
		[handle, order, status],
	);

	const { items, footerState, sentinelRef, retry } = useInfinitePager<
		ProfileGameLogRow,
		number
	>({
		seeds: NO_GAME_SEEDS,
		initialCursor: 1,
		loadMore,
		getKey: (row) => row.log.id,
	});

	// First page: the catalogue skeleton, not an empty grid + spinner, so the
	// page keeps its height when switching tabs or filters.
	if (
		items.length === 0 &&
		footerState !== "exhausted" &&
		footerState !== "error"
	) {
		return (
			<div className="min-h-0 w-full">
				{/* Sentinel first: the pager only fetches page 1 once it is in range. */}
				<div ref={sentinelRef} className="h-px w-full" aria-hidden />
				<HomeCatalogueSearchGridSkeleton label="Loading games…" />
			</div>
		);
	}

	if (items.length === 0 && footerState === "exhausted") {
		return (
			<ProfileSocialEmpty
				icon={Gamepad2}
				title={hasAnyGames ? "No games with this status" : "No games yet"}
				body={
					hasAnyGames
						? "Pick another status to see the rest of their games."
						: "Logged games show up here with status, hours, platform, and score."
				}
			/>
		);
	}

	return (
		<div className="min-h-0 w-full">
			<CataloguePosterGroup
				className={cn(
					HOME_LOBBY_CATALOGUE_GRID_CLASSNAME,
					monochromePeersOnHover &&
						HOME_LOBBY_CATALOGUE_POSTER_GRID_MONOCHROME_CLASSNAME,
				)}
			>
				{items.map((row, index) => {
					const scrim = gameLogCaption(row.log);
					return (
						<MoviePoster
							key={row.log.id}
							movieId={row.game.igdbId}
							listingKind="game"
							title={row.game.title}
							posterUrl={row.game.coverUrl}
							frameClassName="rounded-2xl"
							hoverEffect="elevation"
							posterScrim="sampled"
							posterCaption={scrim.caption}
							posterCaptionSubline={scrim.subline}
							foil={isTopStoredLogRating(row.log.rating)}
							priority={index < 6}
						/>
					);
				})}
			</CataloguePosterGroup>
			{footerState !== "exhausted" ? (
				<div
					ref={sentinelRef}
					className="flex min-h-12 items-center justify-center py-4 text-muted-foreground text-sm"
					aria-live="polite"
				>
					{footerState === "loading" ? (
						<>
							<Loader2 className="size-6 animate-spin" aria-hidden />
							<span className="sr-only">Loading games</span>
						</>
					) : null}
					{footerState === "error" ? (
						<button
							type="button"
							className="underline decoration-dashed underline-offset-2 hover:text-foreground"
							onClick={retry}
						>
							Couldn&apos;t load games — try again
						</button>
					) : null}
				</div>
			) : null}
		</div>
	);
}

/**
 * Profile **Games** category — same lobby layout as Movies & TV: order (left),
 * section tabs (center), status (right). Spec
 * `docs/superpowers/specs/2026-12-16-profile-games-category-design.md`.
 */
export function ProfileGamesLobby({
	handle,
	isMe,
	games,
	onGamesChange,
	gameCounts,
	gameLists,
	monochromePeersOnHover,
}: {
	handle: string;
	isMe: boolean;
	games: ProfileGamesState;
	onGamesChange: (patch: Partial<ProfileGamesState>) => void;
	gameCounts: ProfileGameCounts;
	gameLists: ListBoardRow[];
	monochromePeersOnHover: boolean;
}) {
	const tabs: ProfileGamesTab[] = ["games"];
	if (gameCounts.reviews > 0) tabs.push("reviews");
	if (gameLists.length > 0) tabs.push("lists");
	// No Wishlist privacy setting exists yet, so only the owner sees it.
	if (isMe) tabs.push("wishlist");
	const activeTab = tabs.includes(games.tab) ? games.tab : "games";
	// Order + status only filter the Library grid. Other tabs keep both rails
	// in place (disabled) so the tab pill never shifts columns.
	const railsDisabled = activeTab !== "games";

	return (
		<>
			<div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3">
				<div className="flex min-w-0 justify-center sm:justify-start">
					<SegmentedPillToolbar
						layoutId="profile-games-order-pill"
						aria-label="Game order"
						value={games.order}
						onChange={(order) => onGamesChange({ order })}
						options={ORDER_CHIPS}
						compact
						disabled={railsDisabled}
						className="max-w-full flex-nowrap justify-start"
					/>
				</div>
				<div className="flex w-full min-w-0 max-w-full justify-center">
					<SegmentedPillToolbar
						layoutId="profile-games-tab-pill"
						aria-label="Profile game sections"
						value={activeTab}
						onChange={(tab) => onGamesChange({ tab })}
						options={tabs.map((tab, index) => ({
							id: tab,
							label: TAB_LABEL[tab],
							separatorBefore: index === 1,
						}))}
						compact
						optionClassName="px-2.5 py-2 sm:px-3.5 shrink-0"
						className="w-fit max-w-none shrink-0 flex-nowrap"
					/>
				</div>
				{/* Scrolls instead of clipping **Dropped** on 320px screens. */}
				<div className="flex min-w-0 justify-center overflow-x-auto [scrollbar-width:none] sm:justify-end">
					<SegmentedPillToolbar
						layoutId="profile-games-status-pill"
						aria-label="Game log status"
						value={games.status}
						onChange={(status) => onGamesChange({ status })}
						options={STATUS_CHIPS}
						compact
						disabled={railsDisabled}
						className="max-w-none shrink-0 flex-nowrap"
					/>
				</div>
			</div>

			<div className="min-h-0 flex-1">
				{activeTab === "games" ? (
					<ProfileGameLogsGrid
						key={`${games.order}:${games.status}`}
						handle={handle}
						order={games.order}
						status={games.status}
						monochromePeersOnHover={monochromePeersOnHover}
						hasAnyGames={gameCounts.games > 0}
					/>
				) : null}
				{activeTab === "reviews" ? (
					<ProfileReviewsInfinitePanel
						handle={handle}
						isMe={isMe}
						kind="game"
					/>
				) : null}
				{activeTab === "lists" ? (
					gameLists.length > 0 ? (
						<ProfileListsPanel
							lists={gameLists}
							monochromePeersOnHover={monochromePeersOnHover}
						/>
					) : (
						<ProfileSocialEmpty
							icon={ListMusic}
							title="No public game lists yet"
							body="Game lists appear here once they are shared on the profile."
						/>
					)
				) : null}
				{activeTab === "wishlist" ? <SavedWishlistGrid /> : null}
			</div>
		</>
	);
}
