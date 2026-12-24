import { describe, expect, test } from "bun:test";

import { sliderTouchIntent } from "./use-slider-touch-gate";

describe("sliderTouchIntent", () => {
	test("waits while the finger has barely moved", () => {
		expect(sliderTouchIntent(3, -4)).toBe("pending");
	});

	test("drags on a sideways swipe in either direction", () => {
		expect(sliderTouchIntent(12, 3)).toBe("drag");
		expect(sliderTouchIntent(-12, 3)).toBe("drag");
	});

	test("leaves a vertical swipe to the page scroll", () => {
		expect(sliderTouchIntent(2, -20)).toBe("scroll");
		expect(sliderTouchIntent(8, 30)).toBe("scroll");
	});
});
