import { describe, expect, test } from "bun:test";

import { upcomingReleaseNotice } from "./upcoming-release-notice";

const now = new Date("2026-12-07T12:00:00Z");

describe("upcomingReleaseNotice", () => {
	test("future date: coming soon with the dated line", () => {
		expect(
			upcomingReleaseNotice({
				releaseDate: "2027-01-14",
				verb: "Premieres",
				now,
			}),
		).toEqual({ lead: "Coming soon", when: "Premieres Jan 14, 2027" });
	});

	test("accepts ISO timestamps", () => {
		expect(
			upcomingReleaseNotice({
				releaseDate: "2027-03-03T00:00:00.000Z",
				verb: "Releases",
				now,
			})?.when,
		).toBe("Releases Mar 3, 2027");
	});

	test("released or today: nothing", () => {
		expect(
			upcomingReleaseNotice({
				releaseDate: "2020-06-19",
				verb: "Releases",
				now,
			}),
		).toBeNull();
		expect(
			upcomingReleaseNotice({
				releaseDate: "2026-12-07",
				verb: "Releases",
				now,
			}),
		).toBeNull();
	});

	test("no date but an unreleased status: coming soon without a date", () => {
		expect(
			upcomingReleaseNotice({
				releaseDate: null,
				status: "In Production",
				verb: "Premieres",
				now,
			}),
		).toEqual({ lead: "Coming soon", when: null });
		expect(
			upcomingReleaseNotice({
				releaseDate: null,
				status: "Returning Series",
				verb: "Premieres",
				now,
			}),
		).toBeNull();
	});
});
