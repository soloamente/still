import { describe, expect, test } from "bun:test";

import {
	isProfileShowcaseBadge,
	pickProfileShowcaseBadges,
	shouldNotifyBadgeAward,
} from "./badge-prestige";

const bronze = (id: string, category: string) => ({
	id,
	category,
	tier: "bronze",
	points: 10,
});

describe("badge-prestige", () => {
	test("leaves film-count badges to the cinema card", () => {
		expect(isProfileShowcaseBadge(bronze("watch_1", "watch_milestone"))).toBe(
			false,
		);
		expect(isProfileShowcaseBadge(bronze("watch_10", "watch_milestone"))).toBe(
			false,
		);
		expect(isProfileShowcaseBadge(bronze("prestige_voice", "reviewer"))).toBe(
			true,
		);
	});

	test("shouldNotifyBadgeAward follows showcase rules", () => {
		expect(shouldNotifyBadgeAward(bronze("watch_100", "watch_milestone"))).toBe(
			false,
		);
		expect(shouldNotifyBadgeAward(bronze("rev_1", "reviewer"))).toBe(true);
	});

	test("pickProfileShowcaseBadges prefers higher prestige", () => {
		const rows = pickProfileShowcaseBadges([
			{ badge: bronze("rev_1", "reviewer") },
			{
				badge: {
					id: "prestige_voice",
					category: "reviewer",
					tier: "gold",
					points: 80,
				},
			},
			{ badge: bronze("watch_10", "watch_milestone") },
		]);
		expect(rows.map((r) => r.badge.id)).toEqual(["prestige_voice", "rev_1"]);
	});
});
