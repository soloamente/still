import { randomBytes } from "node:crypto";

export const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";

export const STEAM_CONNECT_COOKIE_NAME = "still:steam-connect:v1";

const STEAM_CONNECT_COOKIE_MAX_AGE_SEC = 15 * 60;

/** Steam OpenID `claimed_id` ends with the 64-bit Steam id. */
export function steamIdFromOpenIdClaimedId(claimedId: string): string | null {
	const prefix = "https://steamcommunity.com/openid/id/";
	if (!claimedId.startsWith(prefix)) return null;
	const id = claimedId.slice(prefix.length).trim();
	return /^\d+$/.test(id) ? id : null;
}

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

export function buildSteamOpenIdRedirectUrl(input: {
	returnTo: string;
	realm: string;
}): string {
	const url = new URL(STEAM_OPENID_ENDPOINT);
	url.searchParams.set("openid.ns", "http://specs.openid.net/auth/2.0");
	url.searchParams.set("openid.mode", "checkid_setup");
	url.searchParams.set("openid.return_to", input.returnTo);
	url.searchParams.set("openid.realm", input.realm);
	url.searchParams.set(
		"openid.identity",
		"http://specs.openid.net/auth/2.0/identifier_select",
	);
	url.searchParams.set(
		"openid.claimed_id",
		"http://specs.openid.net/auth/2.0/identifier_select",
	);
	return url.toString();
}

export function validateSteamOpenIdCallbackParams(input: {
	params: Record<string, string>;
	expectedReturnTo: string;
	expectedNonce: string;
}): boolean {
	if (input.params["openid.mode"] !== "id_res") return false;
	if (input.params["openid.op_endpoint"] !== STEAM_OPENID_ENDPOINT) {
		return false;
	}
	if (input.params["openid.return_to"] !== input.expectedReturnTo) {
		return false;
	}
	const query = new URL(input.expectedReturnTo).searchParams;
	return query.get("nonce") === input.expectedNonce;
}

/**
 * Verifies the patron's Steam OpenID callback via `check_authentication`.
 * Returns the verified Steam id, or null when verification fails.
 */
export async function verifySteamOpenIdCallback(
	params: Record<string, string>,
): Promise<string | null> {
	if (params["openid.mode"] !== "id_res") return null;
	const claimedId = params["openid.claimed_id"] ?? "";
	const steamId = steamIdFromOpenIdClaimedId(claimedId);
	if (!steamId) return null;

	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		body.set(key, value);
	}
	body.set("openid.mode", "check_authentication");

	const res = await fetch(STEAM_OPENID_ENDPOINT, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: body.toString(),
	});
	if (!res.ok) return null;
	const text = await res.text();
	if (!text.includes("is_valid:true")) {
		return null;
	}
	return steamId;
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

export function buildSteamConnectCallbackUrl(
	origin: string,
	nonce: string,
): string {
	const url = new URL(`${origin}/api/games/steam/connect/callback`);
	url.searchParams.set("nonce", nonce);
	return url.toString();
}
