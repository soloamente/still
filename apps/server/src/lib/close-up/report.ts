import { type Round, roundStatus } from "./round";

export type PlayerRound = { player: string; round: Round };

function summarise(rows: readonly PlayerRound[]) {
	const played = rows.filter(({ round }) => round.entries.length > 0);
	const finished = played.filter(
		({ round }) => roundStatus(round) !== "playing",
	);
	const tries = finished.reduce((n, { round }) => n + round.entries.length, 0);
	return {
		played: played.length,
		finished: finished.length,
		won: finished.filter(({ round }) => roundStatus(round) === "won").length,
		averageTries:
			finished.length > 0
				? Math.round((tries / finished.length) * 10) / 10
				: null,
	};
}

export function summariseDay(rows: readonly PlayerRound[]) {
	const isTester = ({ player }: PlayerRound) => player.startsWith("t-");
	return {
		testers: summarise(rows.filter(isTester)),
		others: summarise(rows.filter((row) => !isTester(row))),
	};
}
