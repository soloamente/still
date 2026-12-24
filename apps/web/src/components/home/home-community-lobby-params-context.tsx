"use client";

import { useSearchParams } from "next/navigation";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useLobbyNavigation } from "@/components/lobby/lobby-navigation-provider";
import { parseHomeCommunityActivityScope } from "@/lib/home-community-activity-scope";
import type { CommunityFeedSeed } from "@/lib/home-community-core-fetch";
import type {
	HomeCommunityFeed,
	HomeCommunityRankKind,
} from "@/lib/home-community-feed";
import {
	isFilmTvRankKind,
	isHomeLeaderboardFeed,
} from "@/lib/home-community-feed";
import { parseHomeCommunityReviewSort } from "@/lib/home-community-review-sort";
import {
	type HomeLeaderboardPeriod,
	readViewerTimeZone,
} from "@/lib/home-leaderboard-period";
import type {
	LeaderboardKind,
	LeaderboardPayload,
} from "@/lib/home-leaderboard-types";
import { buildHomeLobbyHref } from "@/lib/home-lobby-url";
import type { MembersLeaderboardPayload } from "@/lib/members-leaderboard-types";
import { fetchCommunityLeaderboard } from "@/lib/still-api-fetch";

/** A board this young is shown again without asking the server. */
const BOARD_FRESH_MS = 60_000;

function boardKey(
	kind: LeaderboardKind,
	period: HomeLeaderboardPeriod,
): string {
	return `${kind}:${period}`;
}

interface HomeCommunityLobbySnapshot {
	feed: HomeCommunityFeed;
	period: HomeLeaderboardPeriod;
	rankKind: HomeCommunityRankKind;
}

/** The rank kind only counts on Ranks: other tabs drop it from the address. */
export function isSameCommunityView(
	a: HomeCommunityLobbySnapshot,
	b: HomeCommunityLobbySnapshot,
): boolean {
	return (
		a.feed === b.feed &&
		a.period === b.period &&
		(!isHomeLeaderboardFeed(a.feed) || a.rankKind === b.rankKind)
	);
}

interface HomeCommunityLobbyParamsContextValue
	extends HomeCommunityLobbySnapshot {
	committedFeed: HomeCommunityFeed;
	committedPeriod: HomeLeaderboardPeriod;
	committedRankKind: HomeCommunityRankKind;
	seed: CommunityFeedSeed;
	leaderboard: LeaderboardPayload | null;
	membersLeaderboard: MembersLeaderboardPayload | null;
	leaderboardsFailed: boolean;
	retryLeaderboards: () => void;
	selectFeed: (feed: HomeCommunityFeed) => void;
	selectPeriod: (period: HomeLeaderboardPeriod) => void;
	selectRankKind: (rankKind: HomeCommunityRankKind) => void;
	/** Warms a board on hover, for the period on screen. */
	prefetchRankKind: (rankKind: HomeCommunityRankKind) => void;
}

const HomeCommunityLobbyParamsContext =
	createContext<HomeCommunityLobbyParamsContextValue | null>(null);

export function HomeCommunityLobbyParamsProvider({
	seed,
	feed,
	period,
	rankKind,
	membersLeaderboard,
	signedIn: _signedIn,
	children,
}: {
	seed: CommunityFeedSeed;
	feed: HomeCommunityFeed;
	period: HomeLeaderboardPeriod;
	rankKind: HomeCommunityRankKind;
	membersLeaderboard: MembersLeaderboardPayload | null;
	signedIn: boolean;
	children: ReactNode;
}) {
	const { navigate } = useLobbyNavigation();
	const searchParams = useSearchParams();
	const reviewSort = parseHomeCommunityReviewSort(
		searchParams.get("reviewSort"),
	);
	const activityScope = parseHomeCommunityActivityScope(
		searchParams.get("activityScope"),
	);

	const [pending, setPending] = useState<HomeCommunityLobbySnapshot | null>(
		null,
	);

	const committed = useMemo<HomeCommunityLobbySnapshot>(
		() => ({ feed, period, rankKind }),
		[feed, period, rankKind],
	);
	const active = pending ?? committed;

	useEffect(() => {
		if (pending && isSameCommunityView(pending, committed)) setPending(null);
	}, [pending, committed]);

	// Film, show and episode boards load in the browser, one at a time, in the
	// viewer's own time zone.
	const [boards, setBoards] = useState<Record<string, LeaderboardPayload>>({});
	const [failedBoards, setFailedBoards] = useState<readonly string[]>([]);
	const boardsInFlight = useRef(new Set<string>());
	const boardFetchedAt = useRef(new Map<string, number>());

	const loadBoard = useCallback(
		async (kind: LeaderboardKind, boardPeriod: HomeLeaderboardPeriod) => {
			const key = boardKey(kind, boardPeriod);
			const age = Date.now() - (boardFetchedAt.current.get(key) ?? 0);
			if (boardsInFlight.current.has(key) || age < BOARD_FRESH_MS) return;
			boardsInFlight.current.add(key);
			setFailedBoards((failed) => failed.filter((other) => other !== key));
			try {
				const board = await fetchCommunityLeaderboard(
					kind,
					boardPeriod,
					readViewerTimeZone(),
				);
				if (!board) throw new Error(`No ${key} board`);
				boardFetchedAt.current.set(key, Date.now());
				setBoards((current) => ({ ...current, [key]: board }));
			} catch (error) {
				console.error("[community] leaderboard failed", error);
				setFailedBoards((failed) => [...failed, key]);
			} finally {
				boardsInFlight.current.delete(key);
			}
		},
		[],
	);

	const activeBoardKind =
		isHomeLeaderboardFeed(active.feed) && isFilmTvRankKind(active.rankKind)
			? active.rankKind
			: null;
	const activeBoardKey =
		activeBoardKind && boardKey(activeBoardKind, active.period);
	const leaderboard = (activeBoardKey && boards[activeBoardKey]) || null;
	const leaderboardsFailed =
		!leaderboard &&
		activeBoardKey != null &&
		failedBoards.includes(activeBoardKey);

	useEffect(() => {
		if (activeBoardKind) void loadBoard(activeBoardKind, active.period);
	}, [activeBoardKind, active.period, loadBoard]);

	const retryLeaderboards = useCallback(() => {
		if (activeBoardKind) void loadBoard(activeBoardKind, active.period);
	}, [activeBoardKind, active.period, loadBoard]);

	const prefetchRankKind = useCallback(
		(kind: HomeCommunityRankKind) => {
			// Reloading the board on screen would drop the pages already opened.
			if (!isFilmTvRankKind(kind) || kind === activeBoardKind) return;
			void loadBoard(kind, active.period);
		},
		[activeBoardKind, active.period, loadBoard],
	);

	const navigateLobby = useCallback(
		(next: HomeCommunityLobbySnapshot) => {
			setPending(next);
			navigate(
				buildHomeLobbyHref({
					browse: "community",
					sort: next.feed,
					period: next.period,
					rankKind: next.rankKind,
					reviewSort: next.feed === "reviews" ? reviewSort : undefined,
					activityScope: next.feed === "activity" ? activityScope : undefined,
				}),
			);
		},
		[navigate, reviewSort, activityScope],
	);

	const selectFeed = useCallback(
		(nextFeed: HomeCommunityFeed) => {
			navigateLobby({
				feed: nextFeed,
				period: active.period,
				rankKind: active.rankKind,
			});
		},
		[active.period, active.rankKind, navigateLobby],
	);

	const selectPeriod = useCallback(
		(nextPeriod: HomeLeaderboardPeriod) => {
			navigateLobby({
				feed: active.feed,
				period: nextPeriod,
				rankKind: active.rankKind,
			});
		},
		[active.feed, active.rankKind, navigateLobby],
	);

	const selectRankKind = useCallback(
		(nextRankKind: HomeCommunityRankKind) => {
			if (!isHomeLeaderboardFeed(active.feed)) return;
			navigateLobby({
				feed: active.feed,
				period: active.period,
				rankKind: nextRankKind,
			});
		},
		[active.feed, active.period, navigateLobby],
	);

	const value = useMemo(
		(): HomeCommunityLobbyParamsContextValue => ({
			feed: active.feed,
			period: active.period,
			rankKind: active.rankKind,
			committedFeed: feed,
			committedPeriod: period,
			committedRankKind: rankKind,
			seed,
			leaderboard,
			membersLeaderboard,
			leaderboardsFailed,
			retryLeaderboards,
			selectFeed,
			selectPeriod,
			selectRankKind,
			prefetchRankKind,
		}),
		[
			active.feed,
			active.period,
			active.rankKind,
			feed,
			period,
			rankKind,
			seed,
			leaderboard,
			membersLeaderboard,
			leaderboardsFailed,
			retryLeaderboards,
			selectFeed,
			selectPeriod,
			selectRankKind,
			prefetchRankKind,
		],
	);

	return (
		<HomeCommunityLobbyParamsContext.Provider value={value}>
			{children}
		</HomeCommunityLobbyParamsContext.Provider>
	);
}

export function useHomeCommunityLobbyParams(): HomeCommunityLobbyParamsContextValue {
	const ctx = useContext(HomeCommunityLobbyParamsContext);
	if (ctx == null) {
		throw new Error(
			"useHomeCommunityLobbyParams must be used within HomeCommunityLobbyParamsProvider",
		);
	}
	return ctx;
}
