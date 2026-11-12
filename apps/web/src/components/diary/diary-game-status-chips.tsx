"use client";

import { useDiaryLobbyParams } from "@/components/diary/diary-lobby-params-context";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type { DiaryGameStatusFilter } from "@/lib/diary-lobby-order";

const STATUS_OPTIONS: readonly {
	id: DiaryGameStatusFilter;
	label: string;
}[] = [
	{ id: "playing", label: "Playing" },
	{ id: "finished", label: "Finished" },
	{ id: "dropped", label: "Dropped" },
];

/** Games diary status pills — replaces venue chips on the Games tab. */
export function DiaryGameStatusChips() {
	const { gameStatus, selectGameStatus } = useDiaryLobbyParams();

	return (
		<SegmentedPillToolbar
			layoutId="diary-game-status-pill"
			aria-label="Game log status"
			value={
				gameStatus === "all" || gameStatus === "playing"
					? "playing"
					: gameStatus
			}
			onChange={(next) => selectGameStatus(next as DiaryGameStatusFilter)}
			options={STATUS_OPTIONS}
			compact
		/>
	);
}
