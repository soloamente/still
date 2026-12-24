import { describe, expect, test } from "bun:test";

import { showAirLine } from "./show-air-line";

const TODAY = "2026-12-23";
const line = (airDate: string, episode = 3, seasons: number | null = 5) =>
	showAirLine(
		{ next: { season: 5, episode, airDate }, seasons },
		"2020",
		TODAY,
	);

describe("showAirLine", () => {
	test("counts down to an episode that is close", () => {
		expect(line("2026-12-23")).toBe("S5 E3 today");
		expect(line("2026-12-24")).toBe("S5 E3 tomorrow");
		expect(line("2027-01-06")).toBe("S5 E3 in 14 days");
	});

	test("names a season premiere, and gives a date when it is far off", () => {
		expect(line("2026-12-26", 1)).toBe("Season 5 in 3 days");
		expect(line("2027-02-12", 1)).toBe("Season 5 on Feb 12, 2027");
	});

	test("says how many seasons when nothing is coming", () => {
		expect(showAirLine({ next: null, seasons: 1 }, "2020", TODAY)).toBe(
			"1 season",
		);
		expect(line("2026-12-20")).toBe("5 seasons");
	});

	test("falls back to the first year", () => {
		expect(showAirLine(null, "2020", TODAY)).toBe("2020");
		expect(showAirLine(null, null, TODAY)).toBeNull();
	});
});
