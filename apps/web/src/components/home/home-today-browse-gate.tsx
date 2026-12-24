"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { useHomeBrowseSurface } from "@/components/home/home-browse-surface-context";
import { todaySlideExitEnabled, todaySlidePage } from "@/lib/home-today-slide";

/**
 * Today on Sense while the (optimistic) browse pill is Movies or TV Shows.
 * Community hides the block immediately. Both catalogues stay mounted so the
 * inactive side can prefetch and Movies ↔ TV can slide without remounting.
 */
export function HomeTodayBrowseGate({
	movie,
	tv,
}: {
	movie: ReactNode;
	tv: ReactNode;
}) {
	const { activeBrowse } = useHomeBrowseSurface();
	// First paint: disable exit motion so the active page does not fly in from off-screen.
	const [hasShownOnce, setHasShownOnce] = useState(false);
	useEffect(() => {
		setHasShownOnce(true);
	}, []);

	if (activeBrowse !== "movies" && activeBrowse !== "tv") return null;

	const page = todaySlidePage(activeBrowse === "tv" ? "tv" : "movies");

	return (
		<div
			// The hidden page waits a few pixels to the side; clip it so the document
			// never scrolls sideways. Each page puts the gutter back itself.
			className="t-today-slide -mx-[15px] overflow-x-clip"
			data-page={page}
			style={{
				["--page-exit-enabled" as string]: todaySlideExitEnabled(hasShownOnce),
			}}
		>
			<section
				className="t-page px-[15px]"
				data-page-id="1"
				inert={activeBrowse !== "movies"}
			>
				{movie}
			</section>
			<section
				className="t-page px-[15px]"
				data-page-id="2"
				inert={activeBrowse !== "tv"}
			>
				{tv}
			</section>
		</div>
	);
}
