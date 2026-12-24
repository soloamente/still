import { describe, expect, test } from "bun:test";

import type { PublicPlanTier } from "./fetch-public-plans";
import {
	buildPricingComparisonSections,
	comingFeatures,
	incrementalPricingFeatures,
	planAction,
	plansAvailableNow,
	pricingAnnualSavingsPercent,
	pricingMaxAnnualSavingsPercent,
	pricingTierCheckoutSlug,
	pricingTierHasCheckoutCta,
	pricingTierIncludesFeatureLabel,
} from "./pricing-tier-display";

function tier(
	id: PublicPlanTier["id"],
	name: string,
	features: PublicPlanTier["features"],
	overrides: Partial<PublicPlanTier> = {},
): PublicPlanTier {
	return {
		id,
		name,
		tagline: "",
		sortOrder: 0,
		priceMonthlyCents: null,
		priceYearlyCents: null,
		purchasable: false,
		checkoutSlugs: null,
		features,
		...overrides,
	};
}

const feature = (key: string, name: string, sortOrder = 0) => ({
	key,
	name,
	description: "",
	buildStatus: "exists",
	sortOrder,
});

describe("incrementalPricingFeatures", () => {
	const tiers = [
		tier("still", "Still", [
			feature("log", "Diary"),
			feature("lists", "Lists"),
		]),
		tier("attuned", "Attuned", [
			feature("log", "Diary"),
			feature("lists", "Lists"),
			feature("stats", "Full stats"),
		]),
		tier("devoted", "Devoted", [
			feature("log", "Diary"),
			feature("beta", "Beta access"),
		]),
	];

	test("still shows full foundation list", () => {
		expect(
			incrementalPricingFeatures(tiers[0], tiers).map((f) => f.key),
		).toEqual(["log", "lists"]);
	});

	test("attuned omits still features", () => {
		expect(
			incrementalPricingFeatures(tiers[1], tiers).map((f) => f.key),
		).toEqual(["stats"]);
	});

	test("devoted omits lower-tier catalogue rows", () => {
		expect(
			incrementalPricingFeatures(tiers[2], tiers).map((f) => f.key),
		).toEqual(["beta"]);
	});
});

describe("pricingTierIncludesFeatureLabel", () => {
	const tiers = [
		tier("still", "Still", []),
		tier("devoted", "Devoted", []),
		tier("immersed", "Immersed", []),
	];

	test("returns null for still", () => {
		expect(pricingTierIncludesFeatureLabel(tiers[0], tiers)).toBeNull();
	});

	test("names the plan below", () => {
		expect(pricingTierIncludesFeatureLabel(tiers[1], tiers)).toBe(
			"Everything in Immersed",
		);
	});
});

describe("buildPricingComparisonSections", () => {
	test("groups features by first tier unlocked", () => {
		const tiers = [
			tier("still", "Still", [feature("log", "Diary", 1)]),
			tier("attuned", "Attuned", [
				feature("log", "Diary", 1),
				feature("stats", "Full stats", 2),
			]),
		];
		const sections = buildPricingComparisonSections(tiers);
		expect(sections[0]?.features.map((f) => f.key)).toEqual(["log"]);
		expect(sections[1]?.features.map((f) => f.key)).toEqual(["stats"]);
	});
});

describe("pricingTierCheckoutSlug", () => {
	test("falls back to devoted slugs when API omits checkoutSlugs", () => {
		expect(
			pricingTierCheckoutSlug({ id: "devoted", checkoutSlugs: null }, "year"),
		).toBe("devoted-yearly");
	});
});

describe("pricingTierHasCheckoutCta", () => {
	test("devoted is always checkout-enabled", () => {
		expect(
			pricingTierHasCheckoutCta({ id: "devoted", purchasable: false }),
		).toBe(true);
	});
});

describe("pricingAnnualSavingsPercent", () => {
	test("computes savings from monthly vs yearly", () => {
		const attuned = tier("attuned", "Attuned", [], {
			priceMonthlyCents: 300,
			priceYearlyCents: 2400,
			purchasable: true,
		});
		expect(pricingAnnualSavingsPercent(attuned)).toBe(33);
		expect(pricingMaxAnnualSavingsPercent([attuned])).toBe(33);
	});
});

describe("promises stay apart from what works", () => {
	const later = { ...feature("alerts", "Alerts"), buildStatus: "planned" };
	const tiers = [
		tier("still", "Still", [feature("log", "Diary")]),
		tier("attuned", "Attuned", [feature("log", "Diary"), later]),
	];

	test("plans list only what works today", () => {
		const names = plansAvailableNow(tiers).map((row) =>
			row.features.map((f) => f.key),
		);
		expect(names).toEqual([["log"], ["log"]]);
	});

	test("a promise takes its status and link from the roadmap", () => {
		const item = {
			id: "plan_alerts",
			title: "Alerts",
			summary: "",
			details: null,
			area: null,
			status: "in_progress" as const,
			startPeriod: null,
			endPeriod: null,
			releasedMonth: null,
			votes: 0,
			mergedIds: [],
		};
		expect(comingFeatures(tiers, { updatedAt: null, items: [item] })).toEqual([
			{
				id: "plan_alerts",
				name: "Alerts",
				description: "",
				planId: "attuned",
				status: "in_progress",
				href: "/roadmap?item=plan_alerts",
			},
		]);
	});

	test("a promise still shows when the roadmap can't be read", () => {
		expect(comingFeatures(tiers, null)[0]).toMatchObject({
			status: "planned",
			href: "/roadmap",
		});
	});
});

describe("planAction", () => {
	const action = (
		planId: "still" | "attuned" | "immersed" | "devoted",
		viewerPlanId: "still" | "immersed" | null,
		canManageBilling = false,
	) => planAction({ planId, viewerPlanId, canManageBilling });

	test("a visitor signs up for Still and subscribes to the rest", () => {
		expect(action("still", null)).toBe("sign-up");
		expect(action("attuned", null)).toBe("subscribe");
	});

	test("your own plan is marked", () => {
		expect(action("still", "still")).toBe("current");
		expect(action("immersed", "immersed", true)).toBe("current");
	});

	test("a gifted plan isn't sold a lower one", () => {
		expect(action("attuned", "immersed")).toBe("included");
		expect(action("devoted", "immersed")).toBe("subscribe");
	});

	test("a subscriber can move to a lower plan", () => {
		expect(action("attuned", "immersed", true)).toBe("subscribe");
	});
});
