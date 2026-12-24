import { describe, expect, test } from "bun:test";
import {
	isPlanFeatureKey,
	MIN_TIER_FOR_FEATURE,
	PLAN_TIER_IDS,
	tierRank,
} from "@still/plans";

import {
	PLAN_FEATURES,
	PLANNED_ROADMAP,
	plannedRoadmapItems,
} from "./plan-catalogue";
import { parseRoadmapItem } from "./roadmap-input";

const listed = PLAN_FEATURES.filter((feature) => feature.tiers.length > 0);

describe("plan catalogue", () => {
	test("uses each key once", () => {
		const keys = PLAN_FEATURES.map((feature) => feature.key);
		expect(new Set(keys).size).toBe(keys.length);
	});

	test("sells a feature on the plan the code asks for", () => {
		for (const feature of listed) {
			if (!isPlanFeatureKey(feature.key)) continue;
			expect(`${feature.key}: ${feature.tiers[0]}`).toBe(
				`${feature.key}: ${MIN_TIER_FOR_FEATURE[feature.key]}`,
			);
		}
	});

	test("lists every feature the code locks", () => {
		const keys = listed.map((feature) => feature.key);
		for (const key of Object.keys(MIN_TIER_FOR_FEATURE)) {
			expect(keys).toContain(key);
		}
	});

	test("gives higher plans everything the lower ones have", () => {
		for (const feature of listed) {
			const [first] = feature.tiers;
			if (!first) continue;
			expect([...feature.tiers]).toEqual(
				PLAN_TIER_IDS.filter((tier) => tierRank(tier) >= tierRank(first)),
			);
		}
	});
});

describe("roadmap entries for planned features", () => {
	test("cover every promise and nothing else", () => {
		const planned = listed
			.filter((feature) => feature.buildStatus === "planned")
			.map((feature) => feature.key);
		expect(Object.keys(PLANNED_ROADMAP).sort()).toEqual(planned.sort());
	});

	test("pass the same checks as the staff editor", () => {
		for (const item of plannedRoadmapItems()) {
			const parsed = parseRoadmapItem({ ...item, isPublished: true });
			expect(parsed.title).toBe(item.title);
			expect(parsed.startPeriod).toBeNull();
		}
	});
});
