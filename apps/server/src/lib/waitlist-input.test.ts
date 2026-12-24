import { describe, expect, test } from "bun:test";

import {
	buildWaitlistConfirmationEmail,
	normalizeWaitlistEmail,
	normalizeWaitlistInterests,
	readReferralCodeFromCookieHeader,
	waitlistClientIp,
} from "./waitlist-input";

describe("normalizeWaitlistEmail", () => {
	test("trims and lowercases so one inbox is one row", () => {
		expect(normalizeWaitlistEmail("  Mara@Example.COM ")).toBe(
			"mara@example.com",
		);
	});

	test("rejects anything that isn't a full address", () => {
		for (const raw of ["", "mara", "mara@", "@example.com", "mara@example"]) {
			expect(normalizeWaitlistEmail(raw)).toBeNull();
		}
	});

	test("rejects spaces inside the address and over-long input", () => {
		expect(normalizeWaitlistEmail("ma ra@example.com")).toBeNull();
		expect(normalizeWaitlistEmail(`${"a".repeat(250)}@example.com`)).toBeNull();
	});
});

describe("normalizeWaitlistInterests", () => {
	test("keeps known interests once, in input order", () => {
		expect(normalizeWaitlistInterests(["music", "movies", "music"])).toEqual([
			"music",
			"movies",
		]);
	});

	test("drops unknown values and tolerates a missing list", () => {
		expect(normalizeWaitlistInterests(["movies", "crypto"])).toEqual([
			"movies",
		]);
		expect(normalizeWaitlistInterests(undefined)).toEqual([]);
	});
});

describe("readReferralCodeFromCookieHeader", () => {
	test("reads the referral cookie the landing page sets", () => {
		expect(
			readReferralCodeFromCookieHeader(
				"theme=dark; still:referral:v1=Mara_42; other=1",
			),
		).toBe("mara_42");
	});

	test("ignores missing, empty and malformed codes", () => {
		expect(readReferralCodeFromCookieHeader(null)).toBeNull();
		expect(readReferralCodeFromCookieHeader("still:referral:v1=")).toBeNull();
		expect(
			readReferralCodeFromCookieHeader("still:referral:v1=%3Cscript%3E"),
		).toBeNull();
	});
});

describe("waitlistClientIp", () => {
	test("prefers the first forwarded hop", () => {
		const headers = new Headers({
			"x-forwarded-for": "203.0.113.7, 10.0.0.1",
		});
		expect(waitlistClientIp(headers)).toBe("203.0.113.7");
	});

	test("falls back to edge headers, then a shared bucket", () => {
		expect(
			waitlistClientIp(new Headers({ "cf-connecting-ip": "198.51.100.2" })),
		).toBe("198.51.100.2");
		expect(waitlistClientIp(new Headers())).toBe("unknown");
	});
});

describe("buildWaitlistConfirmationEmail", () => {
	test("explains the invite code and links back to the site", () => {
		const email = buildWaitlistConfirmationEmail({
			appOrigin: "https://sense.example/",
		});
		expect(email.subject).toBe("You're on the Sense waitlist");
		expect(email.text).toContain("invite code");
		expect(email.text).toContain("https://sense.example");
		expect(email.html).toContain('href="https://sense.example"');
		expect(email.text).not.toContain("https://sense.example/\n");
	});
});
