import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createHmac } from "node:crypto";
import { Elysia } from "elysia";

const ATTUNED_MONTHLY_PRODUCT_ID = "prod_attuned_monthly_test";

const syncProfileFromPolarSubscription = mock(async () => {});
const clearProfileSubscription = mock(async () => {});

mock.module("../lib/sync-profile-subscription", () => ({
	syncProfileFromPolarSubscription,
	clearProfileSubscription,
}));

const SECRET = "whsec_dGVzdC1zZWNyZXQ=";

mock.module("@still/env/server", () => ({
	env: {
		POLAR_WEBHOOK_SECRET: SECRET,
		POLAR_DISCOUNT_REFERRAL10: undefined,
	},
}));

const { polarWebhookRoute } = await import("./polar-webhook");
/** Sends the event the way Polar does: raw snake_case JSON with a real signature. */
function call(event: unknown, signingSecret = SECRET) {
	const body = JSON.stringify(event);
	const timestamp = String(Math.floor(Date.now() / 1000));
	const key = Buffer.from(signingSecret.slice("whsec_".length), "base64");
	const signature = createHmac("sha256", key)
		.update(`msg_test.${timestamp}.${body}`)
		.digest("base64");

	// Same mode as the live app, which reads the body before the route does.
	return new Elysia({ aot: false }).use(polarWebhookRoute).handle(
		new Request("http://localhost/api/polar/webhook", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"webhook-id": "msg_test",
				"webhook-timestamp": timestamp,
				"webhook-signature": `v1,${signature}`,
			},
			body,
		}),
	);
}

describe("polarWebhookRoute", () => {
	beforeEach(() => {
		syncProfileFromPolarSubscription.mockClear();
		clearProfileSubscription.mockClear();
	});

	test("subscription.active syncs attuned tier", async () => {
		const payload = {
			type: "subscription.active",
			timestamp: "2026-07-05T00:00:00.000Z",
			data: {
				id: "sub_test_1",
				customer_id: "cust_test_1",
				product_id: ATTUNED_MONTHLY_PRODUCT_ID,
				status: "active",
				customer: { external_id: "user_test_1" },
				discount_id: null,
			},
		};

		const res = await call(payload);
		expect(res.status).toBe(202);
		expect(await res.json()).toEqual({ ok: true });
		expect(syncProfileFromPolarSubscription).toHaveBeenCalledWith({
			polarCustomerId: "cust_test_1",
			polarSubscriptionId: "sub_test_1",
			productId: ATTUNED_MONTHLY_PRODUCT_ID,
			status: "active",
			referralDiscountUsed: false,
			customerExternalId: "user_test_1",
		});
		expect(clearProfileSubscription).not.toHaveBeenCalled();
	});

	test("invalid signature returns 403", async () => {
		const res = await call(
			{ type: "subscription.active", data: {} },
			"whsec_b3RoZXI=",
		);
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({ error: "Invalid webhook signature" });
		expect(syncProfileFromPolarSubscription).not.toHaveBeenCalled();
		expect(clearProfileSubscription).not.toHaveBeenCalled();
	});

	test("subscription.canceled clears profile subscription", async () => {
		const res = await call({
			type: "subscription.canceled",
			data: {
				id: "sub_test_1",
				customer_id: "cust_test_1",
				product_id: ATTUNED_MONTHLY_PRODUCT_ID,
				status: "canceled",
				customer: { external_id: "user_test_1" },
			},
		});
		expect(res.status).toBe(202);
		expect(clearProfileSubscription).toHaveBeenCalledWith("cust_test_1");
		expect(syncProfileFromPolarSubscription).not.toHaveBeenCalled();
	});

	test("canceling keeps the plan until the paid period ends", async () => {
		const res = await call({
			type: "subscription.canceled",
			data: {
				id: "sub_test_1",
				customer_id: "cust_test_1",
				product_id: ATTUNED_MONTHLY_PRODUCT_ID,
				status: "active",
				cancel_at_period_end: true,
				customer: { external_id: "user_test_1" },
			},
		});
		expect(res.status).toBe(202);
		expect(clearProfileSubscription).not.toHaveBeenCalled();
	});

	test("subscription.revoked ends the plan", async () => {
		const res = await call({
			type: "subscription.revoked",
			data: {
				id: "sub_test_1",
				customer_id: "cust_test_1",
				product_id: ATTUNED_MONTHLY_PRODUCT_ID,
				status: "canceled",
			},
		});
		expect(res.status).toBe(202);
		expect(clearProfileSubscription).toHaveBeenCalledWith("cust_test_1");
	});

	test("customer.state_changed syncs active subscription from nested payload", async () => {
		const res = await call({
			type: "customer.state_changed",
			data: {
				id: "cust_test_1",
				external_id: "user_test_1",
				active_subscriptions: [
					{
						id: "sub_test_1",
						status: "active",
						product_id: ATTUNED_MONTHLY_PRODUCT_ID,
						discount_id: null,
					},
				],
			},
		});
		expect(res.status).toBe(202);
		expect(syncProfileFromPolarSubscription).toHaveBeenCalledWith({
			polarCustomerId: "cust_test_1",
			polarSubscriptionId: "sub_test_1",
			productId: ATTUNED_MONTHLY_PRODUCT_ID,
			status: "active",
			referralDiscountUsed: false,
			customerExternalId: "user_test_1",
		});
	});

	test("customer.state_changed with no active subscriptions clears profile", async () => {
		const res = await call({
			type: "customer.state_changed",
			data: {
				id: "cust_test_1",
				external_id: "user_test_1",
				active_subscriptions: [],
			},
		});
		expect(res.status).toBe(202);
		expect(clearProfileSubscription).toHaveBeenCalledWith("cust_test_1");
		expect(syncProfileFromPolarSubscription).not.toHaveBeenCalled();
	});
});
