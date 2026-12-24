import { describe, expect, test } from "bun:test";

import { diaryLogToQuickLogOpenPayload } from "./diary-open-log";

describe("diaryLogToQuickLogOpenPayload", () => {
	test("carries the saved note and category ratings into the edit sheet", () => {
		const payload = diaryLogToQuickLogOpenPayload(
			{
				log: {
					id: "log-1",
					watchedAt: "2026-12-01T12:00:00.000Z",
					rating: 85,
					liked: false,
					rewatch: false,
					note: "Saw it with Ana",
					categoryRatings: { plot: 90 },
				},
				movie: { tmdbId: 1, title: "Film", posterPath: null, year: null },
				tv: null,
			},
			() => {},
		);
		expect(payload?.note).toBe("Saw it with Ana");
		expect(payload?.categoryRatings).toEqual({ plot: 90 });
	});
});
