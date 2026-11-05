import { describe, expect, mock, test } from "bun:test";

// RSC helpers throw under Bun unless stubbed; the test only asserts settled week/circle.
mock.module("server-only", () => ({}));
mock.module("next/headers", () => ({
	cookies: () => Promise.resolve({ get: () => undefined }),
}));
mock.module("@/lib/server-api", () => ({
	serverApi: async () => ({
		api: {
			taste: {
				"for-you": {
					get: () => Promise.resolve({ error: true }),
				},
			},
		},
	}),
}));

describe("startTodayPickReads", () => {
	test("week and circle are already settled and empty", async () => {
		const { startTodayPickReads } = await import("./today-on-sense-reads");
		const reads = startTodayPickReads();
		expect(await reads.movie.week).toEqual({ pulse: null, timeZone: "UTC" });
		expect(await reads.movie.circle).toBeNull();
		expect(await reads.tv.week).toEqual({ pulse: null, timeZone: "UTC" });
		expect(await reads.tv.circle).toBeNull();
	});
});
