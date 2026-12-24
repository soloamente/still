import { type CSSProperties, Suspense } from "react";

import { HomeTasteMatchedHeroRsc } from "@/components/home/home-taste-matched-hero-rsc";
import { HomeTasteMatchedHeroSkeleton } from "@/components/home/home-taste-matched-hero-skeleton";
import { TodayCircleCardRsc } from "@/components/home/today-circle-card-rsc";
import { TodayCircleCardSkeleton } from "@/components/home/today-circle-card-skeleton";
import { TodayImpressionTracker } from "@/components/home/today-impression-tracker";
import { TodayWeekCardRsc } from "@/components/home/today-week-card-rsc";
import { TodayWeekCardSkeleton } from "@/components/home/today-week-card-skeleton";
import type { TodayMedia, TodayOnSenseReads } from "@/lib/today-on-sense-reads";

/**
 * Today on Sense — signed-in habit layer on `/home`.
 * `/home` uses `shell="bleed"` for the card row only. Inline keeps Your week and From your circle under it.
 * Those cards stream behind independent Suspense
 * boundaries so one slow read never blocks the others (no aggregate fetch).
 * `media` selects the movie or show catalogue; week and circle use the reads
 * the page already filtered.
 */
export function TodayOnSense({
	reads,
	media,
	shell = "inline",
	viewerUserId,
}: {
	reads: TodayOnSenseReads;
	media: TodayMedia;
	/**
	 * `bleed` is the `/home` card row on its own, running to both edges of the
	 * screen. `inline` sits inside the lobby card with week and circle under it.
	 */
	shell?: "inline" | "bleed";
	viewerUserId?: string;
}) {
	const headingId =
		media === "tv" ? "today-on-sense-heading-tv" : "today-on-sense-heading";
	const hero = (
		<Suspense fallback={<HomeTasteMatchedHeroSkeleton media={media} />}>
			<HomeTasteMatchedHeroRsc
				completionMode="today-shell"
				media={media}
				read={reads.pick}
				viewerUserId={viewerUserId}
			/>
		</Suspense>
	);
	return (
		<section
			aria-labelledby={headingId}
			className={
				shell === "bleed"
					? "flex min-w-0 flex-col gap-4"
					: "flex min-w-0 flex-col gap-3 pb-2"
			}
		>
			<h2 id={headingId} className="sr-only">
				Today on Sense
			</h2>
			<TodayImpressionTracker kind="today.viewed" />
			{shell === "bleed" ? (
				// The page gutter `AppShell` puts on `#main-content`.
				<div className="min-w-0" style={{ "--bleed": "15px" } as CSSProperties}>
					{hero}
				</div>
			) : (
				hero
			)}
			{/* `relative z-10` — the pick's media bleed extends under this row. */}
			{shell === "inline" ? (
				<div className="relative z-10 grid min-w-0 gap-3 sm:grid-cols-2">
					<Suspense fallback={<TodayWeekCardSkeleton />}>
						<TodayWeekCardRsc media={media} read={reads.week} />
					</Suspense>
					<Suspense fallback={<TodayCircleCardSkeleton />}>
						<TodayCircleCardRsc media={media} read={reads.circle} />
					</Suspense>
				</div>
			) : null}
		</section>
	);
}
