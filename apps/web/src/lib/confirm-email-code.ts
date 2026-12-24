import { z } from "zod";

import {
	sendSignInCodeErrorMessage,
	signInCodeErrorMessage,
} from "@/lib/sign-in-code";

type AuthClientError = { code?: string; status?: number; message?: string };

/** Matches `EMAIL_SIGN_IN_CODE.expiresInSeconds` on the server. */
const CODE_LIFETIME_MS = 10 * 60 * 1000;
const STORAGE_KEY = "still:email-code:v1";

const sentCodeSchema = z.object({
	account: z.string(),
	email: z.string(),
	sentAt: z.number(),
});
/** The last code sent, so a refresh doesn't cancel it by sending another. */
export type SentEmailCode = z.infer<typeof sentCodeSchema>;

type SentCodeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The code still worth waiting for, or null when a new one is needed. */
export function readSentEmailCode(
	storage: SentCodeStorage,
	account: string,
	now: number,
): SentEmailCode | null {
	try {
		const sent = sentCodeSchema.parse(
			JSON.parse(storage.getItem(STORAGE_KEY) ?? "null"),
		);
		const isCurrent =
			sent.account === account && now - sent.sentAt < CODE_LIFETIME_MS;
		return isCurrent ? sent : null;
	} catch {
		return null;
	}
}

export function writeSentEmailCode(
	storage: SentCodeStorage,
	sent: SentEmailCode | null,
): void {
	try {
		if (sent) storage.setItem(STORAGE_KEY, JSON.stringify(sent));
		else storage.removeItem(STORAGE_KEY);
	} catch {
		// Private windows can refuse storage; a refresh then sends a new code.
	}
}

export function confirmEmailErrorMessage(error: AuthClientError): string {
	if (error.message === "Email already in use") {
		return "That email already has an account. Use a different one.";
	}
	const isKnown =
		error.status === 429 ||
		["INVALID_OTP", "OTP_EXPIRED", "TOO_MANY_ATTEMPTS"].includes(
			error.code ?? "",
		);
	return isKnown
		? signInCodeErrorMessage(error)
		: "Couldn't check that code. Try again.";
}

export function sendConfirmCodeErrorMessage(error: AuthClientError): string {
	if (error.code === "INVALID_EMAIL") return "Enter a full email address.";
	return error.status === 429
		? sendSignInCodeErrorMessage(error)
		: "Couldn't send the code. Try again.";
}
