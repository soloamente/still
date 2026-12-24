import { describe, expect, test } from "bun:test";
import {
	dragGameHours,
	formatGameHoursInput,
	GAME_HOURS_MAX,
	gameHoursFromLog,
	gameHoursPayload,
	parseGameHoursText,
	settleGameHours,
} from "./game-hours-input";

describe("parseGameHoursText", () => {
	test.each([
		["12", 12],
		["12.5", 12.5],
		["12,5", 12.5],
		["400", 400],
		["1,200", 1200],
		["1,200.5", 1200.5],
		[" 42 hours ", 42],
		["42h", 42],
		["1h 30m", 1.5],
		["90 min", 1.5],
		["1:30", 1.5],
		["0", 0],
		["12.34", 12.3],
	])("reads %p", (text, hours) => {
		expect(parseGameHoursText(text)).toBe(hours);
	});

	test.each([
		"",
		"   ",
		"abc",
		"-4",
		"1e5",
		"12 34",
		"1.2.3",
		"1:75",
	])("refuses %p", (text) => {
		expect(parseGameHoursText(text)).toBeNull();
	});

	test("stops at the largest value the diary can hold", () => {
		expect(parseGameHoursText("99999999")).toBe(GAME_HOURS_MAX);
	});
});

describe("gameHoursFromLog", () => {
	test("reads the stored one-decimal text", () => {
		expect(gameHoursFromLog("24.0")).toBe(24);
		expect(gameHoursFromLog("12.5")).toBe(12.5);
	});

	test("no hours stays empty, not zero", () => {
		expect(gameHoursFromLog(null)).toBeNull();
		expect(gameHoursFromLog("")).toBeNull();
		expect(gameHoursFromLog(undefined)).toBeNull();
	});
});

describe("formatGameHoursInput", () => {
	test("drops a trailing zero and never groups digits", () => {
		expect(formatGameHoursInput(24)).toBe("24");
		expect(formatGameHoursInput(12.5)).toBe("12.5");
		expect(formatGameHoursInput(1200)).toBe("1200");
		expect(formatGameHoursInput(null)).toBe("");
	});
});

describe("settleGameHours", () => {
	test("leaving the field keeps a half hour instead of snapping it", () => {
		expect(settleGameHours(12.5, 13, "input-commit")).toBe(12.5);
		expect(settleGameHours(12.34, 12, "input-commit")).toBe(12.3);
	});

	test("leaving the field accepts a clamped value", () => {
		expect(settleGameHours(9999, GAME_HOURS_MAX, "input-commit")).toBe(
			GAME_HOURS_MAX,
		);
	});

	test("stepping down to nothing empties the field", () => {
		expect(settleGameHours(1, 0, "decrement-press")).toBeNull();
		expect(settleGameHours(null, 0, "step-key")).toBeNull();
	});

	test("typing is kept as typed, including zero and empty", () => {
		expect(settleGameHours(null, 0, "input-change")).toBe(0);
		expect(settleGameHours(5, null, "input-change")).toBeNull();
	});
});

describe("dragGameHours", () => {
	test("moves in whole hours from the starting value", () => {
		expect(dragGameHours(12, 20)).toBe(32);
		expect(dragGameHours(12.5, 1)).toBe(13);
		expect(dragGameHours(12.5, -1)).toBe(12);
		expect(dragGameHours(null, 3)).toBe(3);
	});

	test("returning to the start restores the exact value", () => {
		expect(dragGameHours(12.5, 0)).toBe(12.5);
	});

	test("stops at empty and at the maximum", () => {
		expect(dragGameHours(5, -9)).toBeNull();
		expect(dragGameHours(null, -2)).toBeNull();
		expect(dragGameHours(GAME_HOURS_MAX, 4)).toBe(GAME_HOURS_MAX);
	});
});

describe("gameHoursPayload", () => {
	test("sends the hours when there are some", () => {
		expect(gameHoursPayload(12.5, null)).toEqual({ gameHours: 12.5 });
		expect(gameHoursPayload(24, "24.0")).toEqual({ gameHours: 24 });
	});

	test("leaves hours out when there were none", () => {
		expect(gameHoursPayload(null, null)).toEqual({});
	});

	test("clears hours that were saved before", () => {
		expect(gameHoursPayload(null, "24.0")).toEqual({ gameHours: null });
	});
});
