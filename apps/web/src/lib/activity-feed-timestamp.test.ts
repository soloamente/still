import { afterEach, describe, expect, it, setSystemTime } from "bun:test";

import { formatActivityWatchTimestamp } from "./format";

describe("formatActivityWatchTimestamp", () => {
	afterEach(() => {
		setSystemTime();
	});

	it("labels today's watch date as today", () => {
		setSystemTime(new Date("2026-06-07T15:00:00"));
		expect(formatActivityWatchTimestamp(new Date("2026-06-07T12:00:00"))).toBe(
			"today",
		);
	});

	it("labels yesterday's watch date", () => {
		setSystemTime(new Date("2026-06-07T15:00:00"));
		expect(formatActivityWatchTimestamp(new Date("2026-06-06T12:00:00"))).toBe(
			"yesterday",
		);
	});

	it("formats older watch dates without misleading ago labels", () => {
		setSystemTime(new Date("2026-06-07T15:00:00"));
		expect(formatActivityWatchTimestamp(new Date("2026-05-20T12:00:00"))).toBe(
			"May 20",
		);
	});
});
