import { randomBytes, timingSafeEqual } from "node:crypto";
import type { MusicProvider } from "@still/db";

/**
 * Ties a service's answer to the browser and account that asked. Without it,
 * someone could be tricked into linking their account to another person's.
 */
const COOKIE = "still:music-connect:v1";
const MAX_AGE_SEC = 15 * 60;

function secureFlag(): string {
	return process.env.NODE_ENV === "production" ? "; Secure" : "";
}

export function createConnectState(): string {
	return randomBytes(24).toString("base64url");
}

export function connectCookie(
	provider: MusicProvider,
	userId: string,
	state: string,
): string {
	const value = encodeURIComponent(`${provider}.${state}.${userId}`);
	return `${COOKIE}=${value}; Path=/api/music; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${secureFlag()}`;
}

export function clearedConnectCookie(): string {
	return `${COOKIE}=; Path=/api/music; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag()}`;
}

export function isConnectStateValid(input: {
	cookieHeader: string | null;
	provider: MusicProvider;
	userId: string;
	state: unknown;
}): boolean {
	if (typeof input.state !== "string" || input.state.length < 16) return false;
	const raw = (input.cookieHeader ?? "")
		.split(";")
		.map((part) => part.trim())
		.find((part) => part.startsWith(`${COOKIE}=`))
		?.slice(COOKIE.length + 1);
	if (!raw) return false;
	let value: string;
	try {
		value = decodeURIComponent(raw);
	} catch {
		return false;
	}
	const expected = Buffer.from(
		`${input.provider}.${input.state}.${input.userId}`,
	);
	const actual = Buffer.from(value);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}
