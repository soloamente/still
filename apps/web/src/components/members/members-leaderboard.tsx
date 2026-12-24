"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CommunityRankBoard } from "@/components/home/community-rank-board";
import { HomeCommunityEmpty } from "@/components/home/home-community-empty";
import {
	buildPatronMembersLedgerSeed,
	openPatronMembersLedger,
} from "@/components/home/patron-members-ledger-drawer";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import { buildHomeLobbyHref } from "@/lib/home-lobby-url";
import {
	membersLeaderboardLedgerCta,
	membersLeaderboardStatNoun,
} from "@/lib/members-leaderboard";
import type {
	MembersLeaderboardPayload,
	MembersLeaderboardSort,
} from "@/lib/members-leaderboard-types";
import { fetchMembersLeaderboard } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";

/** The Reviews board on Community Ranks. */
export function MembersLeaderboard({
	initialData,
	memberSort,
	period,
	viewerUserId,
}: {
	initialData: MembersLeaderboardPayload | null;
	memberSort: MembersLeaderboardSort;
	period: HomeLeaderboardPeriod;
	viewerUserId: string | null;
}) {
	const router = useRouter();
	const [data, setData] = useState(initialData);
	const [loadingMore, setLoadingMore] = useState(false);

	useEffect(() => {
		setData(initialData);
	}, [initialData]);

	// SSR uses UTC; refetch in the patron's zone so week/month boundaries match local midnight.
	useEffect(() => {
		const tz = readViewerTimeZone();
		if (tz === "UTC") return;

		const controller = new AbortController();
		void (async () => {
			try {
				const next = await fetchMembersLeaderboard(memberSort, period, {
					tz,
					page: 1,
					limit: initialData?.limit,
					signal: controller.signal,
				});
				if (controller.signal.aborted) return;
				if (next) setData(next);
			} catch (err) {
				if (
					controller.signal.aborted ||
					(err instanceof DOMException && err.name === "AbortError") ||
					(err instanceof Error && err.name === "AbortError")
				) {
					return;
				}
				console.error("[members-leaderboard] tz refetch failed", err);
			}
		})();

		return () => controller.abort();
	}, [memberSort, period, initialData?.limit]);

	const items = data?.items ?? [];
	const nextPage = data?.nextPage ?? null;

	async function handleLoadMore() {
		if (!nextPage || loadingMore) return;
		setLoadingMore(true);
		try {
			const tz = readViewerTimeZone();
			const pagePayload = await fetchMembersLeaderboard(memberSort, period, {
				tz: tz === "UTC" ? undefined : tz,
				page: nextPage,
				limit: data?.limit,
			});
			if (!pagePayload) throw new Error("No members page");
			setData((prev) => {
				if (!prev) return pagePayload;
				return {
					...pagePayload,
					items: [...prev.items, ...pagePayload.items],
				};
			});
		} catch (err) {
			console.error("[members-leaderboard] load more failed", err);
			toast.failed("Couldn't load more people.", () => handleLoadMore());
		} finally {
			setLoadingMore(false);
		}
	}

	if (!data) {
		return (
			<HomeCommunityEmpty
				title="Couldn't load the ranks"
				description="Check your connection, then try again."
				onRetry={() => router.refresh()}
			/>
		);
	}

	if (items.length === 0) {
		return (
			<HomeCommunityEmpty
				title="Nobody's ranked yet"
				description="Publish a review to be the first on this board."
				action={{
					href: buildHomeLobbyHref({
						browse: "community",
						sort: "reviews",
						period,
					}),
					label: "Read reviews",
				}}
			/>
		);
	}

	return (
		<CommunityRankBoard
			patrons={items}
			viewerUserId={viewerUserId}
			countNoun={(count) => membersLeaderboardStatNoun(memberSort, count)}
			ledgerCta={membersLeaderboardLedgerCta(memberSort)}
			zeroCountSentence="Write a review to climb the board."
			onOpenLedger={(entry) =>
				openPatronMembersLedger(
					buildPatronMembersLedgerSeed(entry, memberSort, period),
				)
			}
			hasMore={nextPage != null}
			loadingMore={loadingMore}
			onLoadMore={() => void handleLoadMore()}
		/>
	);
}
