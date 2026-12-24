import { describe, expect, test } from "bun:test";

import {
	activityDayLabel,
	activityLogsSummary,
	activityTitleDetail,
	groupActivityByDay,
} from "./community-activity-days";
import type { HomeCommunityActivityItem } from "./home-community-activity";

type LogOverrides = Record<string, unknown> & { tv?: boolean };

function logItem(
	id: string,
	at: string,
	userId: string,
	tmdbId: number,
	{ tv, ...log }: LogOverrides = {},
): HomeCommunityActivityItem {
	const title = { tmdbId, title: `Title ${tmdbId}`, posterPath: null };
	return {
		kind: "log",
		at,
		payload: {
			user: { id: userId, name: userId, image: null },
			profile: null,
			movie: tv ? null : title,
			tv: tv ? title : null,
			log: { id, userId, rating: null, note: null, rewatch: false, ...log },
		},
	};
}

function reviewItem(
	at: string,
	userId: string,
	tmdbId: number,
): HomeCommunityActivityItem {
	return {
		kind: "review",
		at,
		payload: {
			user: { id: userId, name: userId, image: null },
			profile: null,
			movie: { tmdbId, title: `Title ${tmdbId}`, posterPath: null },
			review: { id: `r${tmdbId}`, userId, body: "Good" },
		},
	};
}

describe("groupActivityByDay", () => {
	test("gathers one person's logs from a day even when others logged between", () => {
		const days = groupActivityByDay(
			[
				logItem("1", "2026-12-23T20:00:00Z", "rue", 1),
				logItem("2", "2026-12-23T19:00:00Z", "jane", 2),
				logItem("3", "2026-12-23T18:00:00Z", "rue", 3),
			],
			"UTC",
		);

		expect(days).toHaveLength(1);
		const [rue, jane] = days[0].entries;
		expect(days[0].entries).toHaveLength(2);
		expect(rue.type === "logs" && rue.titles.map((t) => t.log.id)).toEqual([
			"1",
			"3",
		]);
		expect(jane.type === "logs" && jane.titles).toHaveLength(1);
	});

	test("splits days in the viewer's time zone", () => {
		const items = [
			logItem("1", "2026-12-23T03:00:00Z", "rue", 1),
			logItem("2", "2026-12-22T20:00:00Z", "rue", 2),
		];

		expect(groupActivityByDay(items, "UTC")).toHaveLength(2);
		expect(groupActivityByDay(items, "America/New_York")).toHaveLength(1);
	});

	test("counts several episodes of a show as one title", () => {
		const days = groupActivityByDay(
			[
				logItem("1", "2026-12-23T20:00:00Z", "rue", 9, { tv: true }),
				logItem("2", "2026-12-23T19:00:00Z", "rue", 9, { tv: true }),
			],
			"UTC",
		);

		const [entry] = days[0].entries;
		if (entry.type !== "logs") throw new Error("expected logs");
		expect(entry.titles).toHaveLength(1);
		expect(activityTitleDetail(entry.titles[0])).toBe("2 logs");
	});

	test("drops a log when the same person reviewed the title that day", () => {
		const days = groupActivityByDay(
			[
				reviewItem("2026-12-23T20:00:00Z", "rue", 1),
				logItem("1", "2026-12-23T19:00:00Z", "rue", 1),
				logItem("2", "2026-12-23T18:00:00Z", "jane", 1),
			],
			"UTC",
		);

		expect(days[0].entries.map((entry) => entry.type)).toEqual([
			"item",
			"logs",
		]);
	});

	test("keeps a reviewed title's log when it carries a note", () => {
		const days = groupActivityByDay(
			[
				reviewItem("2026-12-23T20:00:00Z", "rue", 1),
				logItem("1", "2026-12-23T19:00:00Z", "rue", 1, { note: "Wow" }),
			],
			"UTC",
		);

		expect(days[0].entries).toHaveLength(2);
	});
});

describe("activityDayLabel", () => {
	const now = new Date("2026-12-23T12:00:00Z");

	test("names recent days and dates older ones", () => {
		expect(activityDayLabel("2026-12-23", now, "UTC")).toBe("Today");
		expect(activityDayLabel("2026-12-22", now, "UTC")).toBe("Yesterday");
		expect(activityDayLabel("2026-12-19", now, "UTC")).toBe("Saturday");
		expect(activityDayLabel("2026-12-01", now, "UTC")).toBe("1 December");
		expect(activityDayLabel("2025-12-01", now, "UTC")).toBe("1 December 2025");
	});
});

describe("activityLogsSummary", () => {
	test("names the medium, or titles for a mix", () => {
		const film = logItem("1", "2026-12-23T20:00:00Z", "rue", 1);
		const show = logItem("2", "2026-12-23T19:00:00Z", "rue", 2, { tv: true });
		const titlesOf = (items: HomeCommunityActivityItem[]) => {
			const [entry] = groupActivityByDay(items, "UTC")[0].entries;
			return entry.type === "logs" ? entry.titles : [];
		};

		expect(activityLogsSummary(titlesOf([film]))).toBe("watched 1 film");
		expect(activityLogsSummary(titlesOf([film, show]))).toBe("logged 2 titles");
	});
});
