import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET_PREFIX = "whsec_";
const SIGNATURE_VERSION = "v1";
const MAX_CLOCK_DRIFT_SECONDS = 5 * 60;

export class PolarWebhookSignatureError extends Error {
	override name = "PolarWebhookSignatureError";
}

export type PolarWebhookEvent = { type: string; data: unknown };

/**
 * Polar signs with one of two keys made from the same secret. Endpoints added
 * or reset since 8 September 2026 follow Standard Webhooks (the decoded part
 * after `whsec_`); older ones use the bytes of the whole secret.
 * https://polar.sh/docs/integrate/webhooks/delivery
 */
function signingKeys(secret: string): Buffer[] {
	const original = Buffer.from(secret, "utf8");
	if (!secret.startsWith(SECRET_PREFIX)) return [original];
	const standard = Buffer.from(secret.slice(SECRET_PREFIX.length), "base64");
	return standard.length > 0 ? [standard, original] : [original];
}

function assertSignature(input: {
	body: string;
	headers: Headers;
	secret: string;
	nowMs: number;
}): void {
	const id = input.headers.get("webhook-id");
	const timestamp = input.headers.get("webhook-timestamp");
	const signatures = input.headers.get("webhook-signature");
	if (!id || !timestamp || !signatures) {
		throw new PolarWebhookSignatureError("Missing signing headers");
	}

	const drift = Math.abs(input.nowMs / 1000 - Number(timestamp));
	if (!Number.isFinite(drift) || drift > MAX_CLOCK_DRIFT_SECONDS) {
		throw new PolarWebhookSignatureError("Timestamp out of range");
	}

	const received = signatures
		.split(" ")
		.map((entry) => entry.split(","))
		.filter(([version]) => version === SIGNATURE_VERSION)
		.map(([, signature]) => Buffer.from(signature ?? "", "base64"));

	const matches = signingKeys(input.secret).some((key) => {
		const expected = createHmac("sha256", key)
			.update(`${id}.${timestamp}.${input.body}`)
			.digest();
		return received.some(
			(signature) =>
				signature.length === expected.length &&
				timingSafeEqual(signature, expected),
		);
	});
	if (!matches) throw new PolarWebhookSignatureError("No matching signature");
}

/**
 * Checks the signature and returns the event as Polar sent it. The payload is
 * not validated against an SDK schema, because those reject other API versions.
 */
export function readPolarWebhookEvent(input: {
	body: string;
	headers: Headers;
	secret: string;
	nowMs?: number;
}): PolarWebhookEvent {
	assertSignature({ ...input, nowMs: input.nowMs ?? Date.now() });

	const event = JSON.parse(input.body) as Partial<PolarWebhookEvent> | null;
	if (typeof event?.type !== "string") {
		throw new Error("Polar webhook body is not an event");
	}
	return { type: event.type, data: event.data };
}
