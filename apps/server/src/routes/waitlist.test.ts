import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const joinWaitlist = mock(async () => ({ created: true }));
const sendWaitlistConfirmation = mock(async () => {});
const hit = mock(
	(_key: string, _opts: { limit: number; windowMs: number }) => ({
		ok: true,
		remaining: 9,
		resetAt: Date.now() + 900_000,
	}),
);

mock.module("../lib/waitlist", () => ({
	joinWaitlist,
	sendWaitlistConfirmation,
}));
mock.module("../lib/rate-limit", () => ({ hit }));

const { waitlistRoute } = await import("./waitlist");

function post(body: unknown, headers: Record<string, string> = {}) {
	return new Elysia().use(waitlistRoute).handle(
		new Request("http://localhost/api/waitlist", {
			method: "POST",
			headers: { "Content-Type": "application/json", ...headers },
			body: JSON.stringify(body),
		}),
	);
}

describe("waitlistRoute", () => {
	beforeEach(() => {
		joinWaitlist.mockClear();
		joinWaitlist.mockImplementation(async () => ({ created: true }));
		sendWaitlistConfirmation.mockClear();
		hit.mockClear();
		hit.mockImplementation(() => ({
			ok: true,
			remaining: 9,
			resetAt: Date.now() + 900_000,
		}));
	});

	test("new email: stores the row and sends one confirmation", async () => {
		const res = await post(
			{ email: " Mara@Example.com ", source: "hero", interests: ["games"] },
			{ cookie: "still:referral:v1=friend42" },
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(joinWaitlist).toHaveBeenCalledWith({
			email: "mara@example.com",
			source: "hero",
			interests: ["games"],
			referralCode: "friend42",
		});
		expect(sendWaitlistConfirmation).toHaveBeenCalledTimes(1);
		expect(sendWaitlistConfirmation).toHaveBeenCalledWith("mara@example.com");
	});

	test("duplicate email: identical response and no second email", async () => {
		joinWaitlist.mockImplementation(async () => ({ created: false }));
		const res = await post({ email: "mara@example.com", source: "closing" });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(sendWaitlistConfirmation).not.toHaveBeenCalled();
	});

	test("email provider failure still answers ok (the row is saved)", async () => {
		sendWaitlistConfirmation.mockImplementationOnce(async () => {
			throw new Error("Resend down");
		});
		const res = await post({ email: "mara@example.com", source: "mid" });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
	});

	test("invalid email: 400 and nothing stored", async () => {
		const res = await post({ email: "mara@", source: "mid" });
		expect(res.status).toBe(400);
		expect(joinWaitlist).not.toHaveBeenCalled();
	});

	test("rate limited: 429 keyed by client IP, nothing stored", async () => {
		hit.mockImplementation(() => ({
			ok: false,
			remaining: 0,
			resetAt: Date.now() + 900_000,
		}));
		const res = await post(
			{ email: "mara@example.com", source: "hero" },
			{ "x-forwarded-for": "203.0.113.7" },
		);
		expect(res.status).toBe(429);
		expect(hit).toHaveBeenCalledWith("waitlist:ip:203.0.113.7", {
			limit: 10,
			windowMs: 900_000,
		});
		expect(joinWaitlist).not.toHaveBeenCalled();
	});

	test("unknown source is rejected by the schema", async () => {
		const res = await post({ email: "mara@example.com", source: "footer" });
		expect(res.status).toBe(422);
		expect(joinWaitlist).not.toHaveBeenCalled();
	});
});
