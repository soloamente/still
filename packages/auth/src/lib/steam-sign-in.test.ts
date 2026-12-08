import { describe, expect, test } from "bun:test";

import {
	parseSteamSignInState,
	pickOpenIdParams,
	serializeSteamSignInState,
	steamSignInErrorRedirect,
	steamSignInRealm,
	steamSignInReturnTo,
} from "./steam-sign-in";

const BASE = "http://localhost:3001/api/auth";
const NONCE = "0123456789abcdef0123";

describe("steam sign-in state cookie", () => {
	test("round-trips nonce and callback", () => {
		const raw = serializeSteamSignInState({
			nonce: NONCE,
			callbackURL: "/home",
		});
		expect(parseSteamSignInState(raw)).toEqual({
			nonce: NONCE,
			callbackURL: "/home",
		});
	});

	test("rejects missing, forged-signature (false) and malformed values", () => {
		expect(parseSteamSignInState(null)).toBeNull();
		expect(parseSteamSignInState(false)).toBeNull();
		expect(parseSteamSignInState("not json")).toBeNull();
		expect(
			parseSteamSignInState('{"nonce":"short","callbackURL":"/"}'),
		).toBeNull();
		expect(parseSteamSignInState(`{"nonce":"${NONCE}"}`)).toBeNull();
	});
});

describe("steam sign-in URLs", () => {
	test("returns to the auth base with the nonce", () => {
		expect(steamSignInReturnTo(BASE, NONCE)).toBe(
			`http://localhost:3001/api/auth/steam/callback?nonce=${NONCE}`,
		);
		expect(steamSignInReturnTo(`${BASE}/`, NONCE)).toBe(
			`http://localhost:3001/api/auth/steam/callback?nonce=${NONCE}`,
		);
	});

	test("uses the web origin as realm", () => {
		expect(steamSignInRealm(BASE)).toBe("http://localhost:3001");
	});

	test("sends errors to the sign-in page", () => {
		expect(steamSignInErrorRedirect(BASE, "steam_not_linked")).toBe(
			"http://localhost:3001/sign-in?error=steam_not_linked",
		);
	});
});

describe("pickOpenIdParams", () => {
	test("keeps only openid.* strings", () => {
		expect(
			pickOpenIdParams({
				nonce: NONCE,
				"openid.mode": "id_res",
				"openid.sig": "abc",
				other: "x",
			}),
		).toEqual({ "openid.mode": "id_res", "openid.sig": "abc" });
	});
});
