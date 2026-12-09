import { describe, expect, test } from "bun:test";
import { summarizeSignInMethods } from "./sign-in-methods-summary";

const linkedAt = new Date("2026-12-04T10:00:00Z");

describe("summarizeSignInMethods", () => {
	test("a single linked provider can't be removed", () => {
		const out = summarizeSignInMethods({
			configured: ["google", "discord", "steam"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.hasPassword).toBe(false);
		expect(out.providers).toEqual([
			{ id: "google", linkedAt: linkedAt.toISOString(), canRemove: false },
			{ id: "discord", linkedAt: null, canRemove: false },
			{ id: "steam", linkedAt: null, canRemove: false },
		]);
	});

	test("a passkey makes the only provider removable", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 1,
		});
		expect(out.providers[0]?.canRemove).toBe(true);
	});

	test("a password counts as another way in", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [
				{ providerId: "credential", createdAt: linkedAt },
				{ providerId: "google", createdAt: linkedAt },
			],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.hasPassword).toBe(true);
		expect(out.providers[0]?.canRemove).toBe(true);
	});

	test("a password plus two linked providers leaves both removable", () => {
		const out = summarizeSignInMethods({
			configured: ["google", "discord"],
			accounts: [
				{ providerId: "credential", createdAt: linkedAt },
				{ providerId: "google", createdAt: linkedAt },
				{ providerId: "discord", createdAt: linkedAt },
			],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.providers.map((p) => p.canRemove)).toEqual([true, true]);
	});

	test("Steam alone can't be removed; with Google both can", () => {
		const steamOnly = summarizeSignInMethods({
			configured: ["steam"],
			accounts: [],
			steamLinkedAt: linkedAt,
			passkeyCount: 0,
		});
		expect(steamOnly.providers).toEqual([
			{ id: "steam", linkedAt: linkedAt.toISOString(), canRemove: false },
		]);
		const both = summarizeSignInMethods({
			configured: ["google", "steam"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: linkedAt,
			passkeyCount: 0,
		});
		expect(both.providers.map((p) => p.canRemove)).toEqual([true, true]);
	});

	test("a linked provider whose keys were removed still shows, after configured ones", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "twitch", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 1,
		});
		expect(out.providers.map((p) => p.id)).toEqual(["google", "twitch"]);
	});

	test("ignores account rows for providers Sense doesn't offer", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "myspace", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.providers.map((p) => p.id)).toEqual(["google"]);
	});
});
