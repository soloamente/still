"use client";

import {
	LobbyCatalogChipFallback,
	LobbyVenueChipFallback,
} from "@/components/app/lobby-suspense-fallbacks";
import { CommunityFeedSkeleton } from "@/components/home/community-feed-skeleton";
import { HomeCommunityHeader } from "@/components/home/home-community-header";

/**
 * Placeholder while the Community RSC payload loads after an optimistic browse tap.
 */
export function CommunityLobbySkeleton() {
	return (
		<div className="flex min-h-0 flex-1 flex-col" aria-busy aria-live="polite">
			<p className="sr-only">Loading community…</p>
			<HomeCommunityHeader
				tabs={<LobbyCatalogChipFallback />}
				trailing={<LobbyVenueChipFallback />}
			/>
			{/* Lists is the default tab. */}
			<CommunityFeedSkeleton feed="lists" />
		</div>
	);
}
