import { describe, expect, test } from "bun:test";
import { buildGameStats } from "./game-stat-strip";

describe("buildGameStats", () => {
	test("time to beat, critics, Sense score (accent), Sense ratings", () => {
		expect(
			buildGameStats({
				mainAndExtras: 58,
				criticScore: 96,
				senseAverage: 8.4,
				senseRatings: 4210,
			}),
		).toEqual([
			{ key: "beat", value: "58h", caption: "Main + extras" },
			{ key: "critics", value: "96", caption: "Critics" },
			{ key: "score", value: "8.4", caption: "Sense score", accent: true },
			{ key: "ratings", value: "4.2k", caption: "Sense ratings" },
		]);
	});

	test("hides the strip when fewer than two figures have data", () => {
		expect(
			buildGameStats({
				mainAndExtras: null,
				criticScore: 80,
				senseAverage: null,
				senseRatings: 0,
			}),
		).toEqual([]);
	});

	test("prints a perfect score as 10, not 10.0", () => {
		const stats = buildGameStats({
			mainAndExtras: 10,
			criticScore: null,
			senseAverage: 10,
			senseRatings: 3,
		});
		expect(stats.find((s) => s.key === "score")?.value).toBe("10");
	});
});
