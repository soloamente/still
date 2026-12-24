import { describe, expect, test } from "bun:test";

import {
	castCreditProminence,
	crewCreditProminence,
} from "./person-credit-prominence";

describe("person credit prominence", () => {
	test("a lead role outranks a small part in a bigger film", () => {
		const lead = castCreditProminence({ vote_count: 9_000, order: 0 });
		const smallPart = castCreditProminence({ vote_count: 37_000, order: 9 });

		expect(lead).toBeGreaterThan(smallPart);
	});

	test("appearing as themselves never counts as known work", () => {
		for (const character of ["Self", "Self - Guest", "Himself", "Herself"]) {
			expect(castCreditProminence({ vote_count: 5_000, character })).toBe(0);
		}
	});

	test("directing counts in full and minor crew jobs do not", () => {
		expect(crewCreditProminence({ vote_count: 1_000, job: "Director" })).toBe(
			1_000,
		);
		expect(
			crewCreditProminence({ vote_count: 1_000, job: "Thanks" }),
		).toBeLessThan(500);
	});

	test("missing votes count as none", () => {
		expect(castCreditProminence({})).toBe(0);
	});
});
