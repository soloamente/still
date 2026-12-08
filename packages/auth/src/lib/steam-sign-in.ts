/**
 * Pure helpers for Steam sign-in (piece 4 — `2026-12-08-steam-sign-in-design.md`).
 * Steam OpenID returns only a Steam ID, so sign-in works for accounts that
 * already connected Steam in Settings.
 */

/** Better Auth path Steam returns the browser to (avoids core `/callback/:id`). */
export const STEAM_SIGN_IN_CALLBACK_PATH = "/steam/callback";

/** Signed state cookie lifetime — the Steam round trip must finish in time. */
export const STEAM_SIGN_IN_STATE_MAX_AGE_SECONDS = 10 * 60;

export type SteamSignInError = "steam_not_linked" | "steam_failed";

export interface SteamSignInState {
	nonce: string;
	callbackURL: string;
}

export function serializeSteamSignInState(state: SteamSignInState): string {
	return JSON.stringify(state);
}

/** Parse the (already signature-checked) state cookie; null when unusable. */
export function parseSteamSignInState(
	raw: string | false | null | undefined,
): SteamSignInState | null {
	if (!raw) return null;
	try {
		const value: unknown = JSON.parse(raw);
		if (typeof value !== "object" || value === null) return null;
		const { nonce, callbackURL } = value as Record<string, unknown>;
		if (typeof nonce !== "string" || nonce.length < 16) return null;
		if (typeof callbackURL !== "string" || callbackURL.length === 0)
			return null;
		return { nonce, callbackURL };
	} catch {
		return null;
	}
}

/** Where Steam sends the browser back: `{baseURL}/steam/callback?nonce=…`. */
export function steamSignInReturnTo(
	authBaseURL: string,
	nonce: string,
): string {
	const url = new URL(
		`${authBaseURL.replace(/\/$/, "")}${STEAM_SIGN_IN_CALLBACK_PATH}`,
	);
	url.searchParams.set("nonce", nonce);
	return url.toString();
}

/** OpenID realm — the web origin that hosts `/api/auth`. */
export function steamSignInRealm(authBaseURL: string): string {
	return new URL(authBaseURL).origin;
}

/** Only the `openid.*` query params go to Steam's `check_authentication`. */
export function pickOpenIdParams(
	query: Record<string, unknown>,
): Record<string, string> {
	const params: Record<string, string> = {};
	for (const [key, value] of Object.entries(query)) {
		if (key.startsWith("openid.") && typeof value === "string") {
			params[key] = value;
		}
	}
	return params;
}

/** `/sign-in?error=…` on the web origin, where the sign-in page shows the alert. */
export function steamSignInErrorRedirect(
	authBaseURL: string,
	error: SteamSignInError,
): string {
	const url = new URL("/sign-in", authBaseURL);
	url.searchParams.set("error", error);
	return url.toString();
}
