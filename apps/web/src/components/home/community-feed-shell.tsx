"use client";

import { type ReactNode, useId } from "react";

import { HomeCommunityLobbyScroll } from "@/components/home/home-community-lobby-scroll";
import type { CuratorSpotlightPatron } from "@/lib/creator-recognition";
import type { HomeLeaderboardPeriod } from "@/lib/home-leaderboard-period";

/** Reviews and Activity: a named section; the tabs above already show its choices. */
export function CommunityFeedShell({
	heading,
	className,
	children,
}: {
	/** For screen readers, e.g. "Top rated reviews this month". */
	heading: string;
	/** Column width. */
	className: string;
	children: ReactNode;
}) {
	const headingId = useId();
	return (
		<HomeCommunityLobbyScroll>
			<section aria-labelledby={headingId} className={className}>
				<h2 id={headingId} className="sr-only">
					{heading}
				</h2>
				{children}
			</section>
		</HomeCommunityLobbyScroll>
	);
}

/**
 * Lists tab — the shelf-card grid sits straight under the page head (no count
 * heading or curator row), three across and centred like the mockup.
 */
export function CommunityListsFeedShell({
	total,
	period,
	children,
}: {
	total: number;
	/** Kept for the RSC payload shape; the Lists tab no longer shows curators. */
	curatorSpotlights?: CuratorSpotlightPatron[];
	period: HomeLeaderboardPeriod;
	children: ReactNode;
}) {
	const label =
		total > 0
			? `${total.toLocaleString()} public ${total === 1 ? "list" : "lists"}`
			: "Public lists";

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<HomeCommunityLobbyScroll contentKey={`lists-${period}`}>
				<section
					aria-label={label}
					className="mx-auto w-full min-w-0 max-w-6xl pt-4"
				>
					{children}
				</section>
			</HomeCommunityLobbyScroll>
		</div>
	);
}
