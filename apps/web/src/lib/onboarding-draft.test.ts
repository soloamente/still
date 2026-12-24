import { describe, expect, test } from "bun:test";

import {
	emptyOnboardingDraft,
	parseOnboardingDraft,
	toggleOnboardingInterest,
} from "@/lib/onboarding-draft";

const draft = {
	...emptyOnboardingDraft({ displayName: "Ada", handle: "ada" }),
	decisions: [
		{
			title: {
				kind: "movie" as const,
				id: 496243,
				title: "Parasite",
				year: 2019,
				posterUrl: "p",
				genres: ["35"],
			},
			rating: 9.5,
			liked: true,
		},
	],
};

describe("parseOnboardingDraft", () => {
	test("reads back what was written", () => {
		expect(parseOnboardingDraft(JSON.stringify(draft))).toEqual(draft);
	});

	test("drops drafts from another version, broken text and bad scores", () => {
		const bad = structuredClone(draft);
		bad.decisions[0].rating = 95;
		for (const raw of [
			null,
			"{",
			"[]",
			JSON.stringify({ ...draft, version: 2 }),
			JSON.stringify({ ...draft, step: "bio" }),
			JSON.stringify(bad),
		]) {
			expect(parseOnboardingDraft(raw)).toBeNull();
		}
	});
});

describe("toggleOnboardingInterest", () => {
	test("adds and removes, always in the same order", () => {
		expect(toggleOnboardingInterest(["game"], "movie")).toEqual([
			"movie",
			"game",
		]);
		expect(toggleOnboardingInterest(["movie", "game"], "movie")).toEqual([
			"game",
		]);
	});
});
