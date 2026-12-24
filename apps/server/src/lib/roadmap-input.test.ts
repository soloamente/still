import { describe, expect, test } from "bun:test";

import {
	cleanBlock,
	cleanLine,
	isVotable,
	parseRoadmapItem,
	parseSuggestion,
	periodMonths,
} from "./roadmap-input";

const base = {
	title: "Example feature",
	summary: "One line",
	status: "planned",
};

describe("periodMonths", () => {
	test("splits a year into three four-month parts", () => {
		const jan = 2027 * 12;
		expect(periodMonths("2027")).toEqual({ first: jan, last: jan + 11 });
		expect(periodMonths("2027-early")).toEqual({ first: jan, last: jan + 3 });
		expect(periodMonths("2027-mid")).toEqual({ first: jan + 4, last: jan + 7 });
		expect(periodMonths("2027-late")).toEqual({
			first: jan + 8,
			last: jan + 11,
		});
	});

	test("rejects exact days and made-up parts", () => {
		for (const bad of ["2027-03-04", "2027-q1", "soon", "1999", ""]) {
			expect(periodMonths(bad)).toBeNull();
		}
	});
});

describe("text cleaning", () => {
	test("removes control and direction-flipping characters", () => {
		expect(cleanLine("  Dark\u0000 \u202Emode\n now ")).toBe("Dark mode now");
	});

	test("keeps markup as plain text and keeps paragraphs", () => {
		expect(cleanBlock("<b>Hi</b>\r\n\r\n\r\n\r\nthere")).toBe(
			"<b>Hi</b>\n\nthere",
		);
	});
});

describe("parseSuggestion", () => {
	test("measures length after cleaning", () => {
		expect(() => parseSuggestion({ title: " \u200B a \u0000 " })).toThrow(
			"at least 4",
		);
		expect(() => parseSuggestion({ title: "a".repeat(81) })).toThrow(
			"up to 80",
		);
		expect(() =>
			parseSuggestion({ title: "Good title", details: "a".repeat(601) }),
		).toThrow("up to 600");
	});

	test("turns an empty explanation into null", () => {
		expect(parseSuggestion({ title: "Good title", details: "  " })).toEqual({
			title: "Good title",
			details: null,
		});
	});
});

describe("parseRoadmapItem", () => {
	test("an idea never carries a date", () => {
		const item = parseRoadmapItem({
			...base,
			status: "exploring",
			startPeriod: "2027-early",
			endPeriod: "2027-late",
		});
		expect(item.startPeriod).toBeNull();
		expect(item.endPeriod).toBeNull();
	});

	test("rejects an end before the start and unknown values", () => {
		expect(() =>
			parseRoadmapItem({
				...base,
				startPeriod: "2027-late",
				endPeriod: "2027-early",
			}),
		).toThrow("before the start");
		expect(() => parseRoadmapItem({ ...base, startPeriod: "2027-13" })).toThrow(
			"isn't valid",
		);
		expect(() => parseRoadmapItem({ ...base, status: "done" })).toThrow(
			"status",
		);
	});

	test("a repeated period is stored once", () => {
		const item = parseRoadmapItem({
			...base,
			startPeriod: "2027-mid",
			endPeriod: "2027-mid",
		});
		expect(item).toMatchObject({ startPeriod: "2027-mid", endPeriod: null });
	});

	test("released features get a month, others never do", () => {
		const now = new Date("2026-12-22T10:00:00Z");
		const released = parseRoadmapItem({ ...base, status: "released" }, now);
		expect(released.releasedMonth).toBe("2026-12");
		expect(
			parseRoadmapItem({ ...base, releasedMonth: "2026-10" }).releasedMonth,
		).toBeNull();
	});

	test("starts as a draft unless published on purpose", () => {
		expect(parseRoadmapItem(base).isPublished).toBe(false);
	});
});

test("votes close once work starts", () => {
	expect(isVotable("exploring")).toBe(true);
	expect(isVotable("planned")).toBe(true);
	expect(isVotable("in_progress")).toBe(false);
	expect(isVotable("released")).toBe(false);
});
