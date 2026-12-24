import { describe, expect, test } from "bun:test";

import { parseTodayPickCookie, todayPickCookie } from "./today-pick-cookie";

const DAY = "2026-12-22";

describe("today pick cookie", () => {
	test("reads back the pick it wrote", () => {
		const value = todayPickCookie("movie", DAY, 345)
			.split(";")[0]
			?.split("=")[1];
		expect(parseTodayPickCookie(value, DAY)).toBe(345);
	});

	test("ignores yesterday's pick", () => {
		expect(parseTodayPickCookie("2026-12-21.345", DAY)).toBeNull();
	});

	test("ignores anything malformed", () => {
		for (const value of [
			undefined,
			"",
			DAY,
			`${DAY}.`,
			`${DAY}.0`,
			`${DAY}.1e3`,
			`${DAY}.1.2`,
		]) {
			expect(parseTodayPickCookie(value, DAY)).toBeNull();
		}
	});
});
