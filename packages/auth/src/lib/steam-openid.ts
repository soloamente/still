/**
 * Steam OpenID 2.0 protocol helpers — shared by Settings **Connect Steam**
 * (`apps/server` games routes) and Steam sign-in (`steam-sign-in-plugin.ts`).
 */

export const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";

/** Steam OpenID `claimed_id` ends with the 64-bit Steam id. */
export function steamIdFromOpenIdClaimedId(claimedId: string): string | null {
	const prefix = "https://steamcommunity.com/openid/id/";
	if (!claimedId.startsWith(prefix)) return null;
	const id = claimedId.slice(prefix.length).trim();
	return /^\d+$/.test(id) ? id : null;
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
