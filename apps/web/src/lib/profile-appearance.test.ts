import { describe, expect, test } from "bun:test";

import {
	inferProfileAccentFromHex,
	readProfileAccentPref,
	resolveProfileAccentColor,
} from "./profile-appearance";

describe("resolveProfileAccentColor", () => {
	test("returns the accent a patron has set", () => {
		expect(resolveProfileAccentColor("#8b9aab")).toBe("#8b9aab");
		expect(resolveProfileAccentColor(" #ABC ")).toBe("#ABC");
	});

	test("is null when no accent is set", () => {
		expect(resolveProfileAccentColor(null)).toBeNull();
		expect(resolveProfileAccentColor(undefined)).toBeNull();
		expect(resolveProfileAccentColor("")).toBeNull();
	});

	test("ignores values that are not a solid hex color", () => {
		expect(resolveProfileAccentColor("orange")).toBeNull();
		expect(resolveProfileAccentColor("#8b9aab00")).toBeNull();
		expect(resolveProfileAccentColor("red;}x{")).toBeNull();
	});
});

describe("custom accents", () => {
	test("reads a saved preset or custom color, and nothing else", () => {
		expect(readProfileAccentPref({ profileAccent: "jade" })).toBe("jade");
		expect(readProfileAccentPref({ profileAccent: "#123abc" })).toBe("#123abc");
		expect(readProfileAccentPref({ profileAccent: "#12" })).toBeNull();
		expect(readProfileAccentPref({ profileAccent: "desert" })).toBeNull();
	});

	test("a stored hex becomes its preset, or stays custom", () => {
		expect(inferProfileAccentFromHex("#2F9E77")).toBe("jade");
		expect(inferProfileAccentFromHex("#123ABC")).toBe("#123abc");
		expect(inferProfileAccentFromHex(null)).toBeNull();
	});
});
