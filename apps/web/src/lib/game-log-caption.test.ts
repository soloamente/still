import { describe, expect, test } from "bun:test";

import { gameLogCaption } from "./game-log-caption";

describe("gameLogCaption", () => {
	test("leads with the score, then status and hours", () => {
		expect(
			gameLogCaption({
				rating: 85,
				gameStatus: "finished",
				gameHours: "40.0",
				gamePlatform: "pc",
			}),
		).toEqual({ caption: "8.5", subline: "Finished · 40 h" });
	});

	test("leads with the status when there is no score", () => {
		expect(
			gameLogCaption({
				rating: null,
				gameStatus: "playing",
				gameHours: "21.9",
				gamePlatform: null,
			}),
		).toEqual({ caption: "Playing", subline: "21.9 h" });
	});

	test("leaves out hours that were never logged", () => {
		expect(
			gameLogCaption({
				rating: null,
				gameStatus: "dropped",
				gameHours: "0.0",
				gamePlatform: null,
			}),
		).toEqual({ caption: "Dropped", subline: null });
	});
});
