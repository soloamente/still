"use client";

import { useHomeBrowseSurface } from "@/components/home/home-browse-surface-context";
import { HomeContinueWatchingRail } from "@/components/home/home-continue-watching-rail";
import type { TvWatchBundle } from "@/lib/tv-watch-types";

/**
 * Continue-watching rail — between the suggestions and the catalogue on the combined Movies page.
 * Films and Shows show it when the patron has rows. Community and any other
 * surface leave it out.
 */
export function HomeTvContinueWatchingSlot({
	items,
}: {
	items: TvWatchBundle[];
}) {
	const { activeBrowse } = useHomeBrowseSurface();
	if (
		(activeBrowse !== "movies" && activeBrowse !== "tv") ||
		items.length === 0
	) {
		return null;
	}

	return (
		<div className="relative z-10 shrink-0" data-continue-watching-rail="">
			<HomeContinueWatchingRail items={items} bleed titleLines={1} />
		</div>
	);
}
