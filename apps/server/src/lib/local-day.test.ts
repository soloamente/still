import { describe, expect, test } from "bun:test";

import { addDays, isValidTimeZone, localDayAt } from "./local-day";

describe("localDayAt", () => {
	test("UTC when the zone is missing", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), null)).toEqual({
			date: "2026-12-15",
			hour: 18,
		});
	});

	test("crosses midnight forwards in Tokyo", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), "Asia/Tokyo")).toEqual({
			date: "2026-12-16",
			hour: 3,
		});
	});

	test("crosses midnight backwards in Los Angeles", () => {
		expect(
			localDayAt(Date.UTC(2026, 11, 15, 6), "America/Los_Angeles"),
		).toEqual({ date: "2026-12-14", hour: 22 });
	});

	test("half-hour zone", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 12), "Asia/Kolkata")).toEqual({
			date: "2026-12-15",
			hour: 17,
		});
	});

	test("follows summer time in Rome", () => {
		expect(localDayAt(Date.UTC(2026, 6, 1, 18), "Europe/Rome").hour).toBe(20);
		expect(localDayAt(Date.UTC(2026, 11, 1, 18), "Europe/Rome").hour).toBe(19);
	});

	test("an invalid zone falls back to UTC", () => {
		expect(localDayAt(Date.UTC(2026, 11, 15, 18), "Mars/Base")).toEqual({
			date: "2026-12-15",
			hour: 18,
		});
	});
});

describe("isValidTimeZone", () => {
	test("accepts IANA zones and rejects others", () => {
		expect(isValidTimeZone("Europe/Rome")).toBe(true);
		expect(isValidTimeZone("Mars/Base")).toBe(false);
		expect(isValidTimeZone("")).toBe(false);
		expect(isValidTimeZone("x".repeat(80))).toBe(false);
	});
});

describe("addDays", () => {
	test("moves across a month end", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2026-03-01", -14)).toBe("2026-02-15");
	});
});
