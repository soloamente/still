import { describe, expect, test } from "bun:test";

import {
	confirmEmailErrorMessage,
	readSentEmailCode,
	sendConfirmCodeErrorMessage,
	writeSentEmailCode,
} from "@/lib/confirm-email-code";

function memoryStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	};
}

const sent = { account: "a@x.com", email: "b@x.com", sentAt: 1_000 };

describe("the last code sent", () => {
	test("survives a refresh, with the corrected address", () => {
		const storage = memoryStorage();
		writeSentEmailCode(storage, sent);
		expect(readSentEmailCode(storage, "a@x.com", 60_000)).toEqual(sent);
	});

	test("is dropped once it has expired", () => {
		const storage = memoryStorage();
		writeSentEmailCode(storage, sent);
		expect(readSentEmailCode(storage, "a@x.com", 601_001)).toBeNull();
	});

	test("is never used for another account", () => {
		const storage = memoryStorage();
		writeSentEmailCode(storage, sent);
		expect(readSentEmailCode(storage, "c@x.com", 2_000)).toBeNull();
	});

	test("is forgotten when cleared or unreadable", () => {
		const storage = memoryStorage();
		writeSentEmailCode(storage, sent);
		writeSentEmailCode(storage, null);
		expect(readSentEmailCode(storage, "a@x.com", 2_000)).toBeNull();
		storage.setItem("still:email-code:v1", "{nope");
		expect(readSentEmailCode(storage, "a@x.com", 2_000)).toBeNull();
	});
});

describe("error copy", () => {
	test("never talks about signing in", () => {
		for (const error of [
			{ code: "INVALID_OTP" },
			{ code: "OTP_EXPIRED" },
			{ code: "TOO_MANY_ATTEMPTS" },
			{ status: 429 },
			{ status: 500 },
		]) {
			expect(confirmEmailErrorMessage(error)).not.toContain("sign");
			expect(sendConfirmCodeErrorMessage(error)).not.toContain("sign");
		}
	});

	test("says when an address is already taken", () => {
		expect(
			confirmEmailErrorMessage({ message: "Email already in use" }),
		).toContain("already has an account");
	});
});
