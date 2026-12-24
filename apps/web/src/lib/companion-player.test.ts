import { describe, expect, test } from "bun:test";

import { COMPANION_EXAMPLE } from "./companion-page-copy";
import {
	companionCountdownProgress,
	companionLogSec,
	companionMinutesLeft,
	companionStageAt,
	companionStartSec,
} from "./companion-player";

const HOUR = 3600;

describe("companion player", () => {
	test("logs at 90% and counts down the 15 minutes before it", () => {
		expect(companionLogSec(HOUR)).toBe(3240);
		expect(companionStageAt(3240 - 901, HOUR)).toBe("watching");
		expect(companionStageAt(3240 - 900, HOUR)).toBe("countdown");
		expect(companionStageAt(3239, HOUR)).toBe("countdown");
		expect(companionStageAt(3240, HOUR)).toBe("logged");
	});

	test("rounds the minutes left up, and never shows zero", () => {
		expect(companionMinutesLeft(3240 - 61, HOUR)).toBe("2 min");
		expect(companionMinutesLeft(3239, HOUR)).toBe("1 min");
	});

	test("fills the ring from the start of the countdown to the log", () => {
		expect(companionCountdownProgress(0, HOUR)).toBe(0);
		expect(companionCountdownProgress(3240 - 450, HOUR)).toBe(0.5);
		expect(companionCountdownProgress(HOUR, HOUR)).toBe(1);
	});

	test("the example starts while it is only being watched", () => {
		const { durationSec } = COMPANION_EXAMPLE;
		const startSec = companionStartSec(durationSec);
		expect(startSec).toBeGreaterThan(0);
		expect(companionStageAt(startSec, durationSec)).toBe("watching");
	});
});
