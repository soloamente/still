import { describe, expect, test } from "bun:test";

import {
	fallbackWaveColor,
	mainColorFromPixels,
	mixWaveColor,
	TASTE_WAVE,
	tasteWaveDisorder,
	tasteWaveFrameAt,
	type WaveRgb,
	waveColorFromHex,
	waveColorPair,
} from "./taste-wave-model";

describe("tasteWaveDisorder", () => {
	test("aligned patrons get perfectly ordered waves", () => {
		expect(tasteWaveDisorder(100)).toBe(0);
		expect(tasteWaveDisorder(95)).toBe(0);
	});

	test("disorder only grows as the match drops", () => {
		const values = [95, 80, 60, 40, 20, 0].map(tasteWaveDisorder);
		for (let i = 1; i < values.length; i++) {
			expect(values[i]).toBeGreaterThanOrEqual(values[i - 1] as number);
		}
		expect(tasteWaveDisorder(0)).toBe(1);
	});
});

describe("tasteWaveFrameAt", () => {
	test("waits near the portraits until there is a result", () => {
		const frame = tasteWaveFrameAt(null);
		expect(frame.front).toBe(TASTE_WAVE.holdFront);
		expect(frame.met).toBe(false);
		expect(frame.done).toBe(false);
	});

	test("starts from where it was waiting", () => {
		expect(tasteWaveFrameAt(0).front).toBeCloseTo(TASTE_WAVE.holdFront);
	});

	test("the fronts meet in the middle and strike there", () => {
		const before = tasteWaveFrameAt(TASTE_WAVE.travelMs - 1);
		const meeting = tasteWaveFrameAt(TASTE_WAVE.travelMs);
		expect(before.met).toBe(false);
		expect(before.strike).toBe(0);
		expect(meeting.met).toBe(true);
		expect(meeting.front).toBeCloseTo(1);
		expect(meeting.strike).toBeCloseTo(1);
		expect(meeting.count).toBe(0);
	});

	test("calms down to a slow swell that never stops", () => {
		const end = tasteWaveFrameAt(TASTE_WAVE.travelMs + TASTE_WAVE.settleMs);
		expect(end.done).toBe(true);
		expect(end.count).toBe(1);
		expect(end.speed).toBeCloseTo(TASTE_WAVE.idleSpeed);
		expect(end.speed).toBeGreaterThan(0);
		expect(tasteWaveFrameAt(60_000)).toEqual(end);
		expect(end.strike).toBe(0);
		expect(end.front).toBeCloseTo(TASTE_WAVE.endFront);
	});
});

describe("wave colours", () => {
	const distance = (a: WaveRgb, b: WaveRgb) =>
		Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
	const hex = (value: string) => waveColorFromHex(value) as WaveRgb;

	test("takes the real colour a photo is most coloured by", () => {
		const color = mainColorFromPixels(
			new Uint8ClampedArray([
				20, 20, 22, 255, 200, 200, 200, 255, 220, 40, 30, 255, 210, 50, 40, 255,
			]),
		) as WaveRgb;
		expect(distance(color, [215 / 255, 45 / 255, 35 / 255])).toBeLessThan(0.01);
	});

	test("a muted photo stays muted", () => {
		const [r, g, b] = mainColorFromPixels(
			new Uint8ClampedArray([150, 120, 100, 255]),
		) as WaveRgb;
		expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeCloseTo(50 / 255);
	});

	test("a grey photo gives its grey, an empty one nothing", () => {
		const grey = new Uint8ClampedArray([90, 90, 90, 255, 110, 110, 110, 255]);
		expect(mainColorFromPixels(grey)?.[0]).toBeCloseTo(100 / 255);
		expect(mainColorFromPixels(new Uint8ClampedArray([9, 9, 9, 0]))).toBeNull();
	});

	test("reads accents as short or long hex only", () => {
		expect(waveColorFromHex("#f00")).toEqual([1, 0, 0]);
		expect(waveColorFromHex("#00ff00")).toEqual([0, 1, 0]);
		expect(waveColorFromHex("red")).toBeNull();
	});

	test("readable, distinct accents are used exactly as set", () => {
		const coral = hex("#d9533f");
		const cobalt = hex("#4a72d8");
		const [a, b] = waveColorPair(coral, cobalt);
		expect(distance(a, coral)).toBeLessThan(0.01);
		expect(distance(b, cobalt)).toBeLessThan(0.01);
	});

	test("the same colour twice becomes a light and a deep one", () => {
		for (const value of ["#d9533f", "#2f9e77", "#8b9aab", "#000000"]) {
			const [a, b] = waveColorPair(hex(value), hex(value));
			expect(distance(a, b)).toBeGreaterThan(0.25);
		}
	});

	test("near-black still gives a wave that can be seen", () => {
		const [a] = waveColorPair(hex("#1a0505"), hex("#4a72d8"));
		expect(Math.max(...a)).toBeGreaterThan(0.5);
	});

	test("a handle always falls back to the same colour", () => {
		expect(fallbackWaveColor("ada")).toEqual(fallbackWaveColor("ADA"));
	});

	test("mixing arrives at the target", () => {
		expect(mixWaveColor([0, 0, 0], [1, 0.5, 0], 1)).toEqual([1, 0.5, 0]);
	});
});
