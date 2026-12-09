import { describe, expect, test } from "bun:test";
import { formatRelativeTime } from "./relative-time";

const now = new Date("2026-12-09T12:00:00Z");

describe("formatRelativeTime", () => {
	test("just now under a minute", () => {
		expect(formatRelativeTime("2026-12-09T11:59:30Z", now)).toBe("Just now");
	});
	test("hours", () => {
		expect(formatRelativeTime("2026-12-09T10:00:00Z", now)).toBe("2 hours ago");
	});
	test("weeks", () => {
		expect(formatRelativeTime("2026-11-18T12:00:00Z", now)).toBe("3 weeks ago");
	});
});
