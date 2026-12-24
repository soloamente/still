export type GameCommunityPlay = {
	/** Public logs, one per patron. */
	playersCount: number;
	statusCounts: { playing: number; finished: number; dropped: number };
	/** Average of the hours patrons wrote down; null when nobody did. */
	averageHours: number | null;
};

/** How far patrons got with a game. Only public logs count. */
export function gameCommunityPlay(
	logs: readonly {
		visibility: string;
		gameStatus: string | null;
		gameHours: string | null;
	}[],
): GameCommunityPlay {
	const open = logs.filter((log) => log.visibility === "public");
	const countOf = (status: string) =>
		open.filter((log) => log.gameStatus === status).length;
	const hours = open
		.map((log) => (log.gameHours == null ? Number.NaN : Number(log.gameHours)))
		.filter((value) => Number.isFinite(value) && value > 0);
	return {
		playersCount: open.length,
		statusCounts: {
			playing: countOf("playing"),
			finished: countOf("finished"),
			dropped: countOf("dropped"),
		},
		averageHours: hours.length
			? Math.round(
					(hours.reduce((sum, value) => sum + value, 0) / hours.length) * 10,
				) / 10
			: null,
	};
}
