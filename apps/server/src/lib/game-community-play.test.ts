import { expect, test } from "bun:test";
import { gameCommunityPlay } from "./game-community-play";

test("counts public logs by status and averages the hours written down", () => {
	expect(
		gameCommunityPlay([
			{ visibility: "public", gameStatus: "finished", gameHours: "40.5" },
			{ visibility: "public", gameStatus: "playing", gameHours: "10" },
			{ visibility: "public", gameStatus: "dropped", gameHours: null },
			{ visibility: "private", gameStatus: "finished", gameHours: "900" },
		]),
	).toEqual({
		playersCount: 3,
		statusCounts: { playing: 1, finished: 1, dropped: 1 },
		averageHours: 25.3,
	});
});

test("no public logs is empty, not zero hours", () => {
	expect(gameCommunityPlay([])).toEqual({
		playersCount: 0,
		statusCounts: { playing: 0, finished: 0, dropped: 0 },
		averageHours: null,
	});
});
