import { describe, expect, test } from "bun:test";
import { groupForPlatform, matchesPlatformPill } from "./game-platform";

describe("groupForPlatform", () => {
	test("Windows, Mac, and Linux are PC", () => {
		expect(groupForPlatform({ id: 6, family: null })).toBe("pc");
		expect(groupForPlatform({ id: 14, family: null })).toBe("pc");
		expect(groupForPlatform({ id: 3, family: null })).toBe("pc");
	});

	test("families map onto the three console pills", () => {
		expect(groupForPlatform({ id: 1, family: "PlayStation" })).toBe(
			"playstation",
		);
		expect(groupForPlatform({ id: 2, family: "Xbox" })).toBe("xbox");
		expect(groupForPlatform({ id: 4, family: "Nintendo" })).toBe("nintendo");
	});

	test("a phone is other", () => {
		expect(groupForPlatform({ id: 34, family: null })).toBe("other");
	});
});

describe("matchesPlatformPill", () => {
	test("All keeps every game", () => {
		expect(matchesPlatformPill(["other"], "all")).toBe(true);
	});

	test("a multi-platform game matches each of its pills", () => {
		expect(matchesPlatformPill(["pc", "nintendo"], "pc")).toBe(true);
		expect(matchesPlatformPill(["pc", "nintendo"], "nintendo")).toBe(true);
		expect(matchesPlatformPill(["pc"], "xbox")).toBe(false);
	});
});
