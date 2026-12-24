import { describe, expect, test } from "bun:test";

import {
	formatMemberSince,
	MEMBERSHIP_STOCKS,
	membershipPatternSeed,
	membershipStockId,
} from "./stock";

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return channel <= 0.04045
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** The dimmest the foil on the type gets over the colour end: see `low` in the shader. */
function dimFoil(foil: string, ink: string): string {
	const channels = [1, 3, 5].map((at) => {
		const read = (hex: string) => Number.parseInt(hex.slice(at, at + 2), 16);
		return Math.round(read(foil) * 0.45 + read(ink) * 0.55)
			.toString(16)
			.padStart(2, "0");
	});
	return `#${channels.join("")}`;
}

describe("MEMBERSHIP_STOCKS", () => {
	test("gives every plan and staff their own colours", () => {
		const stocks = Object.values(MEMBERSHIP_STOCKS);
		expect(stocks).toHaveLength(5);
		expect(new Set(stocks.map((stock) => stock.to)).size).toBe(5);
		expect(new Set(stocks.map((stock) => stock.foil)).size).toBe(5);
	});

	test("gives every plan its own pattern", () => {
		const { still, attuned, immersed, devoted } = MEMBERSHIP_STOCKS;
		const patterns = [still, attuned, immersed, devoted].map(
			(stock) => stock.pattern,
		);
		expect(new Set(patterns).size).toBe(4);
	});

	test("keeps type readable at both ends of the print", () => {
		for (const stock of Object.values(MEMBERSHIP_STOCKS)) {
			for (const ground of [stock.from, stock.to]) {
				expect(contrast(stock.ink, ground)).toBeGreaterThan(4.5);
			}
			expect(
				contrast(dimFoil(stock.foil, stock.ink), stock.to),
			).toBeGreaterThan(4.5);
		}
	});
});

describe("membershipStockId", () => {
	test("uses the plan for members", () => {
		expect(membershipStockId("immersed", null)).toBe("immersed");
		expect(membershipStockId("still", "user")).toBe("still");
	});

	test("puts staff stock ahead of the plan", () => {
		expect(membershipStockId("immersed", "owner")).toBe("staff");
		expect(membershipStockId("still", "support")).toBe("staff");
	});
});

describe("membershipPatternSeed", () => {
	test("is stable per handle and differs between handles", () => {
		expect(membershipPatternSeed("Ada")).toEqual(membershipPatternSeed("ada"));
		expect(membershipPatternSeed("ada")).not.toEqual(
			membershipPatternSeed("grace"),
		);
	});
});

describe("formatMemberSince", () => {
	test("formats dates and ISO strings", () => {
		expect(formatMemberSince("2026-05-13T18:43:41.883Z")).toBe("May 2026");
		expect(formatMemberSince(new Date("2025-12-31T23:59:00Z"))).toBe(
			"December 2025",
		);
	});

	test("returns null when there is no usable date", () => {
		expect(formatMemberSince(null)).toBeNull();
		expect(formatMemberSince("soon")).toBeNull();
	});
});
