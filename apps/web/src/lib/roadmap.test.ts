import { describe, expect, test } from "bun:test";

import {
	buildTimeline,
	findRoadmapItem,
	groupByPeriod,
	itemDateLabel,
	itemSpan,
	matchingItems,
	periodLabel,
	periodMonthsLabel,
	periodSpan,
	type RoadmapItem,
	releasedItems,
	votesLabel,
} from "./roadmap";

const NOW = new Date("2026-12-16T12:00:00Z");

function item(id: string, over: Partial<RoadmapItem> = {}): RoadmapItem {
	return {
		id,
		title: `Feature ${id}`,
		summary: "Summary",
		details: null,
		area: null,
		status: "planned",
		startPeriod: null,
		endPeriod: null,
		releasedMonth: null,
		votes: 0,
		mergedIds: [],
		...over,
	};
}

describe("periods", () => {
	test("read as rough dates", () => {
		expect(periodLabel("2027-early")).toBe("Early 2027");
		expect(periodLabel("2027")).toBe("2027");
		expect(periodMonthsLabel("2027-early")).toBe("January to April");
		expect(periodMonthsLabel("2027-mid")).toBe("May to August");
		expect(periodMonthsLabel("2027-late")).toBe("September to December");
		expect(periodMonthsLabel("2027")).toBeNull();
	});

	test("the three parts fill the year without gaps", () => {
		const [early, mid, late] = ["early", "mid", "late"].map((part) =>
			periodSpan(`2027-${part}`),
		);
		expect(mid?.first).toBe((early?.last ?? 0) + 1);
		expect(late?.first).toBe((mid?.last ?? 0) + 1);
		expect(late?.last).toBe(periodSpan("2027")?.last);
	});

	test("unknown values have no place on the chart", () => {
		expect(periodSpan("soon")).toBeNull();
		expect(itemSpan(item("a", { startPeriod: "soon" }))).toBeNull();
	});
});

test("date labels cover spans, releases and no date", () => {
	expect(itemDateLabel(item("a"))).toBe("No date yet");
	expect(
		itemDateLabel(
			item("a", { startPeriod: "2027-early", endPeriod: "2027-mid" }),
		),
	).toBe("Early 2027 to Mid 2027");
	expect(
		itemDateLabel(item("a", { status: "released", releasedMonth: "2026-11" })),
	).toBe("November 2026");
});

test("groups run soonest first, vaguer periods after exact ones, no date last", () => {
	const groups = groupByPeriod([
		item("none", { status: "exploring" }),
		item("year", { startPeriod: "2027" }),
		item("late", { startPeriod: "2027-late" }),
		item("early", { startPeriod: "2027-early" }),
		item("spans", { startPeriod: "2027-early", endPeriod: "2027-late" }),
		item("out", { status: "released", releasedMonth: "2026-10" }),
	]);
	expect(groups.map((group) => group.id)).toEqual([
		"2027-early",
		"2027-late",
		"2027",
		"none",
	]);
	expect(groups[1]?.items.map((entry) => entry.id)).toEqual(["late", "spans"]);
});

test("released features are newest first", () => {
	const ids = releasedItems([
		item("old", { status: "released", releasedMonth: "2026-02" }),
		item("new", { status: "released", releasedMonth: "2026-11" }),
		item("not-yet"),
	]).map((entry) => entry.id);
	expect(ids).toEqual(["new", "old"]);
});

describe("buildTimeline", () => {
	const items = [
		item("mid", { startPeriod: "2027-mid" }),
		item("out", { status: "released", releasedMonth: "2026-10" }),
		item("idea", { status: "exploring" }),
	];

	test("covers whole years and places bars by share", () => {
		const line = buildTimeline(items, NOW);
		expect(line.start).toBe(2026 * 12);
		expect(line.months).toBe(24);
		const [out, mid] = line.bars;
		expect(out?.item.id).toBe("out");
		expect(out?.left).toBeCloseTo(9 / 24);
		expect(out?.width).toBeCloseTo(1 / 24);
		expect(mid?.left).toBeCloseTo(16 / 24);
		expect(mid?.width).toBeCloseTo(4 / 24);
	});

	test("today sits inside December 2026", () => {
		const { today } = buildTimeline(items, NOW);
		expect(today).toBeGreaterThan(11 / 24);
		expect(today).toBeLessThan(12 / 24);
	});

	test("chart and undated list together hold every feature once", () => {
		const line = buildTimeline(items, NOW);
		const ids = [...line.bars.map((bar) => bar.item), ...line.undated].map(
			(entry) => entry.id,
		);
		expect(ids.sort()).toEqual(["idea", "mid", "out"]);
	});

	test("an empty roadmap still shows this year", () => {
		const line = buildTimeline([], NOW);
		expect(line).toMatchObject({ months: 12, bars: [], undated: [] });
	});

	test("bars never leave the chart", () => {
		const line = buildTimeline(
			[
				item("a", { startPeriod: "2026-early", endPeriod: "2029-late" }),
				item("b", {
					status: "released",
					startPeriod: "2027-late",
					releasedMonth: "2026-03",
				}),
			],
			NOW,
		);
		for (const bar of line.bars) {
			expect(bar.left).toBeGreaterThanOrEqual(0);
			expect(bar.width).toBeGreaterThan(0);
			expect(bar.left + bar.width).toBeLessThanOrEqual(1);
		}
	});
});

test("old links to merged features open the one they joined", () => {
	const items = [item("a", { mergedIds: ["old"] }), item("b")];
	expect(findRoadmapItem(items, "old")?.id).toBe("a");
	expect(findRoadmapItem(items, "b")?.id).toBe("b");
	expect(findRoadmapItem(items, "gone")).toBeNull();
	expect(findRoadmapItem(items, null)).toBeNull();
});

test("typing finds features that share words", () => {
	const items = [
		item("a", { title: "Offline diary" }),
		item("b", { title: "Shared lists", summary: "Edit a diary together" }),
	];
	expect(matchingItems(items, "of")).toEqual([]);
	expect(matchingItems(items, "offline diary mode")[0]?.id).toBe("a");
	expect(matchingItems(items, "podcasts")).toEqual([]);
});

test("one vote is singular", () => {
	expect(votesLabel(1)).toBe("1 vote");
	expect(votesLabel(0)).toBe("0 votes");
	expect(votesLabel(1200)).toBe("1,200 votes");
});
