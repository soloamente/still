import { describe, expect, test } from "bun:test";

import { canSeeAdultContent } from "./adult-content-policy";

const NOW = new Date("2026-12-24T12:00:00");
const ON = { showAdultContent: true };

describe("canSeeAdultContent", () => {
	test("needs the setting and an age of 18 or more", () => {
		expect(canSeeAdultContent(ON, "1990-06-05", NOW)).toBe(true);
		expect(canSeeAdultContent({}, "1990-06-05", NOW)).toBe(false);
		expect(canSeeAdultContent(null, "1990-06-05", NOW)).toBe(false);
	});

	test("the setting alone is not enough without a date of birth", () => {
		expect(canSeeAdultContent(ON, null, NOW)).toBe(false);
	});

	test("under 18 never sees it, whatever the setting says", () => {
		expect(canSeeAdultContent(ON, "2010-01-01", NOW)).toBe(false);
		expect(canSeeAdultContent(ON, "2008-12-25", NOW)).toBe(false);
	});
});
