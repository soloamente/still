import { randomBytes } from "node:crypto";

// OpenID 2.0 protocol helpers are shared with Steam sign-in (`@still/auth`).
export {
	buildSteamOpenIdRedirectUrl,
	STEAM_OPENID_ENDPOINT,
	steamIdFromOpenIdClaimedId,
	validateSteamOpenIdCallbackParams,
	verifySteamOpenIdCallback,
} from "@still/auth/lib/steam-openid";

export const STEAM_CONNECT_COOKIE_NAME = "still:steam-connect:v1";

const STEAM_CONNECT_COOKIE_MAX_AGE_SEC = 15 * 60;

export function createSteamConnectNonce(): string {
	return randomBytes(16).toString("base64url");
}

export function buildSteamConnectCookieValue(
	userId: string,
	nonce: string,
): string {
	return `${userId}.${nonce}`;
}

/** Read the connect nonce cookie and confirm it is bound to this signed-in patron. */
export function readSteamConnectNonceFromCookieHeader(
	cookieHeader: string | null,
	userId: string,
): string | null {
	if (!cookieHeader) return null;
	const prefix = `${STEAM_CONNECT_COOKIE_NAME}=`;
	const part = cookieHeader
		.split(";")
		.map((entry) => entry.trim())
		.find((entry) => entry.startsWith(prefix));
	if (!part) return null;
	let raw: string;
	try {
		raw = decodeURIComponent(part.slice(prefix.length)).trim();
	} catch {
		return null;
	}
	const dot = raw.indexOf(".");
	if (dot <= 0) return null;
	const cookieUserId = raw.slice(0, dot);
	const nonce = raw.slice(dot + 1);
	if (cookieUserId !== userId || nonce.length < 8) return null;
	return nonce;
}

export function serializeSteamConnectCookie(value: string): string {
	const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
	return `${STEAM_CONNECT_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${STEAM_CONNECT_COOKIE_MAX_AGE_SEC}${secure}`;
}

export function clearSteamConnectCookie(): string {
	const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
	return `${STEAM_CONNECT_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function webAppOriginForSteamConnect(request: Request): string {
	const fromEnv =
		process.env.WEB_APP_ORIGIN?.trim() ||
		process.env.BETTER_AUTH_URL?.trim() ||
		"";
	if (fromEnv) return fromEnv.replace(/\/$/, "");
	const host =
		request.headers.get("x-forwarded-host") ?? request.headers.get("host");
	const proto = request.headers.get("x-forwarded-proto") ?? "http";
	if (host) return `${proto}://${host}`.replace(/\/$/, "");
	return "http://localhost:3001";
}

/** Where the Steam connect round trip lands: only these two, never a free URL. */
export type SteamConnectReturn = "profile" | "security";

export function parseSteamConnectReturn(value: unknown): SteamConnectReturn {
	return value === "security" ? "security" : "profile";
}

export function steamConnectSettingsPath(target: SteamConnectReturn): string {
	return target === "security"
		? "/me/settings/security"
		: "/me/settings/connections";
}

export function buildSteamConnectCallbackUrl(
	origin: string,
	nonce: string,
	target: SteamConnectReturn = "profile",
): string {
	const url = new URL(`${origin}/api/games/steam/connect/callback`);
	url.searchParams.set("nonce", nonce);
	// Part of the OpenID return_to, so Steam's signature covers it too.
	if (target === "security") url.searchParams.set("return", "security");
	return url.toString();
}
