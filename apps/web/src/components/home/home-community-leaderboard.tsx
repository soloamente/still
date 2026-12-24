"use client";

import { useEffect, useState } from "react";

import { CommunityRankBoard } from "@/components/home/community-rank-board";
import { HomeCommunityEmpty } from "@/components/home/home-community-empty";
import { openPatronWatchLedger } from "@/components/home/patron-watch-ledger-drawer";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import type {
	LeaderboardKind,
	LeaderboardPayload,
} from "@/lib/home-leaderboard-types";
import {
	leaderboardKindCountLabel,
	leaderboardKindLedgerCta,
} from "@/lib/leaderboard-kind-labels";
import { fetchCommunityLeaderboard } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";

const ZERO_COUNT_SENTENCE: Record<LeaderboardKind, string> = {
	films: "Log a film to climb the board.",
	tv: "Finish a season to climb the board.",
	episodes: "Log an episode to climb the board.",
};

/**
 * Film, show and episode boards.
 * Includes every public profile (zero-log patrons appear with count 0).
 */
export function HomeCommunityLeaderboard({
	kind,
	data: initialData,
	viewerUserId,
}: {
	kind: LeaderboardKind;
	data: LeaderboardPayload;
	viewerUserId: string | null;
}) {
	const [data, setData] = useState(initialData);
	const [loadingMore, setLoadingMore] = useState(false);

	useEffect(() => {
		setData(initialData);
	}, [initialData]);

	const entries = data.entries;
	const nextPage = data.nextPage;

	async function handleLoadMore() {
		if (!nextPage || loadingMore) return;
		setLoadingMore(true);
		try {
			const tz = readViewerTimeZone();
			const pagePayload = await fetchCommunityLeaderboard(
				kind,
				data.period,
				tz,
				{ page: nextPage, limit: data.limit },
			);
			if (!pagePayload) throw new Error("No leaderboard page");
			setData((prev) => ({
				...pagePayload,
				entries: [...prev.entries, ...pagePayload.entries],
			}));
		} catch (err) {
			console.error("[home-community-leaderboard] load more failed", err);
			toast.failed("Couldn't load more people.", () => handleLoadMore());
		} finally {
			setLoadingMore(false);
		}
	}

	if (entries.length === 0) {
		return (
			<HomeCommunityEmpty
				title="Nobody's ranked yet"
				description="Everyone with a public profile gets a rank here."
			/>
		);
	}

	return (
		<CommunityRankBoard
			patrons={entries}
			viewerUserId={viewerUserId}
			offPageViewer={data.viewer}
			countNoun={(count) => leaderboardKindCountLabel(kind, count)}
			ledgerCta={leaderboardKindLedgerCta(kind)}
			zeroCountSentence={ZERO_COUNT_SENTENCE[kind]}
			onOpenLedger={({ rank: _rank, count: _count, ...patron }) =>
				openPatronWatchLedger({ ...patron, kind, period: data.period })
			}
			hasMore={nextPage != null}
			loadingMore={loadingMore}
			onLoadMore={() => void handleLoadMore()}
		/>
	);
}
