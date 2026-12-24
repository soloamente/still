import { describe, expect, test } from "bun:test";

import { parseTasteOverlapResponse } from "./sense-taste-overlap";

const payload = (accentColor?: unknown) => ({
	viewer: { handle: "ada", displayName: "Ada", accentColor },
	target: { handle: "bo", displayName: "Bo" },
	overlap: {
		compatibilityPercent: 70,
		framingHeadline: "Close",
		framingSubline: "Mostly",
	},
});

describe("parseTasteOverlapResponse accents", () => {
	test("keeps a set accent", () => {
		expect(
			parseTasteOverlapResponse(payload("#4a72d8"))?.viewer.accentColor,
		).toBe("#4a72d8");
	});

	test("gives null when it is unset, missing or not text", () => {
		expect(parseTasteOverlapResponse(payload(null))?.viewer.accentColor).toBe(
			null,
		);
		expect(parseTasteOverlapResponse(payload(5))?.viewer.accentColor).toBe(
			null,
		);
		expect(parseTasteOverlapResponse(payload())?.target.accentColor).toBe(null);
	});
});
