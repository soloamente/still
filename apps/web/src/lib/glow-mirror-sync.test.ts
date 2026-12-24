import { describe, expect, test } from "bun:test";

import { mirrorAction } from "./glow-mirror-sync";

const SETTLED = 10_000;

describe("mirrorAction", () => {
	test("leaves a copy that is in step alone", () => {
		expect(
			mirrorAction({ state: 1, time: 12 }, { state: 1, time: 12.3 }, SETTLED),
		).toEqual({ kind: "none" });
	});

	test("follows a skip in the trailer", () => {
		expect(
			mirrorAction({ state: 1, time: 60 }, { state: 1, time: 12 }, SETTLED),
		).toEqual({ kind: "seek", to: 60 });
	});

	test("waits for the last seek to land", () => {
		expect(
			mirrorAction({ state: 1, time: 60 }, { state: 3, time: 12 }, 500),
		).toEqual({ kind: "none" });
	});

	test("pauses and resumes with the trailer", () => {
		expect(
			mirrorAction({ state: 2, time: 12 }, { state: 1, time: 12 }, SETTLED),
		).toEqual({ kind: "pause" });
		expect(
			mirrorAction({ state: 1, time: 12 }, { state: 2, time: 12 }, SETTLED),
		).toEqual({ kind: "play" });
	});
});
