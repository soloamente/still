import { describe, expect, test } from "bun:test";
import { couponHoloForSavings } from "./coupon-foil";
import { foilByKey } from "./engine";

describe("couponHoloForSavings", () => {
	test("a missing or tiny saving stays a still brushed print", () => {
		expect(couponHoloForSavings(null).motion).toBe("still");
		expect(couponHoloForSavings(0).foil.key).toBe("brushed");
		expect(couponHoloForSavings(12).motion).toBe("still");
	});

	test("a moderate saving only moves under the pointer", () => {
		const look = couponHoloForSavings(28);
		expect(look.motion).toBe("hover");
		expect(look.foil.key).toBe("ice");
	});

	test("a deep saving drifts and steps up the material", () => {
		const mid = couponHoloForSavings(41);
		expect(mid.motion).toBe("drift");
		expect(mid.foil.key).toBe("holo");
		const deep = couponHoloForSavings(80);
		expect(deep.motion).toBe("drift");
		expect(deep.foil.key).toBe("cosmos");
		expect(deep.intensity).toBeGreaterThan(mid.intensity);
	});

	test("the deepest cuts run the original Vault material unscaled", () => {
		const deep = couponHoloForSavings(80);
		expect(deep.intensity).toBe(1);
		expect(deep.foil).toEqual(foilByKey("cosmos"));
	});

	test("smaller cuts keep the same layers, only fainter", () => {
		const mid = couponHoloForSavings(41);
		const catalog = foilByKey("holo");
		expect(mid.foil.layers).toHaveLength(catalog.layers.length);
		expect(mid.foil.layers[0]?.img).toBe(catalog.layers[0]?.img);
		expect(mid.foil.layers[0]?.base).toBeLessThan(catalog.layers[0]?.base ?? 0);
		expect(mid.foil.glare).toBeLessThan(catalog.glare);
	});

	test("the sweep comes round more often the bigger the cut, and never on a still ticket", () => {
		expect(couponHoloForSavings(10).sweepSeconds).toBeNull();
		const hover = couponHoloForSavings(28).sweepSeconds ?? 0;
		const deep = couponHoloForSavings(80).sweepSeconds ?? 0;
		expect(hover).toBeGreaterThan(deep);
		expect(deep).toBe(4);
	});

	test("drifting tickets print on the original card's pink ground", () => {
		expect(couponHoloForSavings(41).bodyGrad).toBe(
			"linear-gradient(115deg, #ffd9e8, #fcc2dc, #f7aecf, #f9bcc9)",
		);
	});

	test("scaling a ticket foil does not change the shared catalog material", () => {
		const before = foilByKey("holo").layers[0]?.base;
		couponHoloForSavings(50);
		expect(foilByKey("holo").layers[0]?.base).toBe(before);
	});
});
