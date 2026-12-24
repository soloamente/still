"use client";

import { useId } from "react";

import { useHomeCommunityLobbyParams } from "@/components/home/home-community-lobby-params-context";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import {
	HOME_LEADERBOARD_PERIODS,
	type HomeLeaderboardPeriod,
} from "@/lib/home-leaderboard-period";

const PERIOD_SELECT_OPTIONS = HOME_LEADERBOARD_PERIODS.map(({ id, label }) => ({
	value: id,
	label,
}));

/** Week · Month · Year · All time: a rail from `sm`, one named pill on phones. */
export function HomeCommunityPeriodToolbar() {
	const selectId = useId();
	const { period, selectPeriod } = useHomeCommunityLobbyParams();

	return (
		<>
			<div className="hidden shrink-0 sm:block">
				<SegmentedPillToolbar
					layoutId="home-community-period-pill"
					aria-label="Time period"
					compact
					value={period}
					onChange={(next: HomeLeaderboardPeriod) => selectPeriod(next)}
					options={HOME_LEADERBOARD_PERIODS}
				/>
			</div>
			<div className="sm:hidden">
				<StillPopoverSelect
					id={selectId}
					value={period}
					onChange={(next) => selectPeriod(next as HomeLeaderboardPeriod)}
					options={PERIOD_SELECT_OPTIONS}
					placeholder="Time period"
					listAriaLabel="Time period"
					popoverSide="bottom"
					popoverAlign="end"
					wrapperClassName="min-h-0 w-auto"
					triggerClassName="h-11 w-auto gap-1.5 rounded-full bg-background px-4 font-medium text-sm"
					contentClassName="w-auto min-w-40"
				/>
			</div>
		</>
	);
}
