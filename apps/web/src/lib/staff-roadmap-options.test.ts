import { describe, expect, test } from "bun:test";

import { periodOptions, releaseMonthOptions } from "./staff-roadmap-options";

const NOW = new Date("2027-01-15T12:00:00Z");

describe("periodOptions", () => {
	test("starts at this year and names whole years plainly", () => {
		const options = periodOptions(NOW, null);
		expect(options.slice(0, 4)).toEqual([
			{ value: "2027-early", label: "Early 2027" },
			{ value: "2027-mid", label: "Mid 2027" },
			{ value: "2027-late", label: "Late 2027" },
			{ value: "2027", label: "Some time in 2027" },
		]);
	});

	test("keeps an older period the feature already has", () => {
		expect(periodOptions(NOW, "2026-late")[0]).toEqual({
			value: "2026-late",
			label: "Late 2026",
		});
	});
});

describe("releaseMonthOptions", () => {
	test("counts back across the new year", () => {
		expect(
			releaseMonthOptions(NOW, null)
				.slice(0, 2)
				.map((option) => option.label),
		).toEqual(["January 2027", "December 2026"]);
	});

	test("lists a kept month once", () => {
		const values = releaseMonthOptions(NOW, "2026-12").map(
			(option) => option.value,
		);
		expect(values.filter((value) => value === "2026-12")).toHaveLength(1);
	});
});
