import { describe, expect, test } from "bun:test";

import {
	formatSubscriptionBillingInterval,
	subscriptionStatusBadgeCopy,
} from "@/lib/subscription-identity-card";

describe("subscriptionStatusBadgeCopy", () => {
	test("maps known statuses", () => {
		expect(subscriptionStatusBadgeCopy("active").label).toBe("Active");
		expect(subscriptionStatusBadgeCopy("past_due").label).toBe("Payment issue");
		expect(subscriptionStatusBadgeCopy("canceled").label).toBe("Canceled");
		expect(subscriptionStatusBadgeCopy(null).label).toBe("Free");
	});
});

describe("formatSubscriptionBillingInterval", () => {
	test("formats month and year", () => {
		expect(formatSubscriptionBillingInterval("month")).toBe("Monthly billing");
		expect(formatSubscriptionBillingInterval("year")).toBe("Annual billing");
		expect(formatSubscriptionBillingInterval(null)).toBeNull();
	});
});
