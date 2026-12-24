import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";

import {
	PolarWebhookSignatureError,
	readPolarWebhookEvent,
} from "./polar-webhook-event";

const SECRET = `whsec_${Buffer.from("a-test-key-of-32-bytes-in-length").toString("base64")}`;
const NOW_MS = Date.UTC(2026, 11, 24, 12);
const NOW_SECONDS = NOW_MS / 1000;
const BODY = JSON.stringify({
	type: "subscription.active",
	data: { id: "sub_1" },
});

const standardKey = Buffer.from(SECRET.slice("whsec_".length), "base64");
const originalKey = Buffer.from(SECRET, "utf8");

function signedHeaders(
	key: Buffer,
	{ body = BODY, timestamp = NOW_SECONDS } = {},
) {
	const signature = createHmac("sha256", key)
		.update(`msg_1.${timestamp}.${body}`)
		.digest("base64");
	return new Headers({
		"webhook-id": "msg_1",
		"webhook-timestamp": String(timestamp),
		"webhook-signature": `v1,${signature}`,
	});
}

const read = (headers: Headers, body = BODY) =>
	readPolarWebhookEvent({ body, headers, secret: SECRET, nowMs: NOW_MS });

describe("readPolarWebhookEvent", () => {
	test("accepts Standard Webhooks signing (endpoints since September 2026)", () => {
		expect(read(signedHeaders(standardKey))).toEqual({
			type: "subscription.active",
			data: { id: "sub_1" },
		});
	});

	test("accepts Polar's original signing", () => {
		expect(read(signedHeaders(originalKey)).type).toBe("subscription.active");
	});

	test("accepts any matching signature when several are sent", () => {
		const headers = signedHeaders(standardKey);
		headers.set(
			"webhook-signature",
			`v1,bm90LWl0 ${headers.get("webhook-signature")}`,
		);
		expect(read(headers).type).toBe("subscription.active");
	});

	test("refuses a signature made with another key", () => {
		expect(() => read(signedHeaders(Buffer.from("other")))).toThrow(
			PolarWebhookSignatureError,
		);
	});

	test("refuses a body that was changed after signing", () => {
		expect(() => read(signedHeaders(standardKey), `${BODY} `)).toThrow(
			PolarWebhookSignatureError,
		);
	});

	test("refuses requests more than five minutes old or early", () => {
		for (const drift of [-301, 301]) {
			expect(() =>
				read(signedHeaders(standardKey, { timestamp: NOW_SECONDS + drift })),
			).toThrow(PolarWebhookSignatureError);
		}
	});

	test("refuses requests without the signing headers", () => {
		expect(() => read(new Headers())).toThrow(PolarWebhookSignatureError);
	});

	test("never matches on an empty key", () => {
		const headers = signedHeaders(Buffer.alloc(0));
		expect(() =>
			readPolarWebhookEvent({
				body: BODY,
				headers,
				secret: "whsec_",
				nowMs: NOW_MS,
			}),
		).toThrow(PolarWebhookSignatureError);
	});

	test("refuses a signed body that is not an event", () => {
		const body = "[]";
		expect(() => read(signedHeaders(standardKey, { body }), body)).toThrow(
			"not an event",
		);
	});
});
