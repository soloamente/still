import { describe, expect, test } from "bun:test";

import { ordinal, resolveCommunityStanding } from "./community-standing";

const board = [
	{ rank: 1, userId: "rue", displayName: "Rue", count: 40 },
	{ rank: 2, userId: "me", displayName: "Me", count: 30 },
	{ rank: 3, userId: "jane", displayName: "Jane", count: 30 },
];

describe("resolveCommunityStanding", () => {
	test("measures the gap to the person above", () => {
		expect(resolveCommunityStanding(board, "me")?.rival).toEqual({
			name: "Rue",
			gap: 10,
			position: "ahead",
		});
	});

	test("measures the lead over the runner-up when first", () => {
		expect(resolveCommunityStanding(board, "rue")?.rival).toEqual({
			name: "Me",
			gap: 10,
			position: "behind",
		});
	});

	test("reports a tie as no gap", () => {
		expect(resolveCommunityStanding(board, "jane")?.rival?.gap).toBe(0);
	});

	test("falls back to the server's rank when the viewer isn't loaded", () => {
		const standing = resolveCommunityStanding(board, "far", {
			rank: 80,
			count: 2,
		});

		expect(standing).toEqual({ rank: 80, count: 2, rival: null });
	});

	test("is null for guests and private profiles", () => {
		expect(resolveCommunityStanding(board, null)).toBeNull();
		expect(resolveCommunityStanding(board, "hidden")).toBeNull();
	});
});

describe("ordinal", () => {
	test("handles the teens", () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal)).toEqual([
			"1st",
			"2nd",
			"3rd",
			"4th",
			"11th",
			"12th",
			"13th",
			"21st",
			"112th",
		]);
	});
});
