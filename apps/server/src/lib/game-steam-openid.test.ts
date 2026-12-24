import { describe, expect, test } from "bun:test";

import {
	buildSteamConnectCallbackUrl,
	buildSteamOpenIdRedirectUrl,
	parseSteamConnectReturn,
	readSteamConnectNonceFromCookieHeader,
	STEAM_OPENID_ENDPOINT,
	steamConnectSettingsPath,
	steamIdFromOpenIdClaimedId,
	validateSteamOpenIdCallbackParams,
} from "./game-steam-openid";

describe("steamIdFromOpenIdClaimedId", () => {
	test("parses the patron id from claimed_id", () => {
		expect(
			steamIdFromOpenIdClaimedId(
				"https://steamcommunity.com/openid/id/76561197960287930",
			),
		).toBe("76561197960287930");
	});

	test("rejects malformed claimed ids", () => {
		expect(
			steamIdFromOpenIdClaimedId("https://example.com/not-steam"),
		).toBeNull();
	});
});

describe("buildSteamOpenIdRedirectUrl", () => {
	test("targets Steam login with return_to and realm", () => {
		const returnTo = buildSteamConnectCallbackUrl(
			"https://sense.app",
			"nonce-abc",
		);
		const url = new URL(
			buildSteamOpenIdRedirectUrl({
				returnTo,
				realm: "https://sense.app",
			}),
		);
		expect(url.hostname).toBe("steamcommunity.com");
		expect(url.searchParams.get("openid.mode")).toBe("checkid_setup");
		expect(url.searchParams.get("openid.return_to")).toBe(returnTo);
		expect(url.searchParams.get("openid.realm")).toBe("https://sense.app");
	});
});

describe("Steam connect callback guards", () => {
	test("reads the nonce cookie only for the signed-in patron", () => {
		expect(
			readSteamConnectNonceFromCookieHeader(
				"still:steam-connect:v1=user_1.nonce-abc",
				"user_1",
			),
		).toBe("nonce-abc");
		expect(
			readSteamConnectNonceFromCookieHeader(
				"still:steam-connect:v1=user_2.nonce-abc",
				"user_1",
			),
		).toBeNull();
	});

	test("requires Steam endpoint and return_to", () => {
		const returnTo = buildSteamConnectCallbackUrl(
			"https://sense.app",
			"nonce-abc",
		);
		expect(
			validateSteamOpenIdCallbackParams({
				params: {
					"openid.mode": "id_res",
					"openid.op_endpoint": STEAM_OPENID_ENDPOINT,
					"openid.return_to": returnTo,
				},
				expectedReturnTo: returnTo,
				expectedNonce: "nonce-abc",
			}),
		).toBe(true);
		expect(
			validateSteamOpenIdCallbackParams({
				params: {
					"openid.mode": "id_res",
					"openid.op_endpoint": "https://evil.example/openid/login",
					"openid.return_to": returnTo,
				},
				expectedReturnTo: returnTo,
				expectedNonce: "nonce-abc",
			}),
		).toBe(false);
	});
});

describe("Steam connect return target", () => {
	test("adds return=security to the callback URL only for Security", () => {
		expect(
			buildSteamConnectCallbackUrl("http://localhost:3001", "abc", "security"),
		).toBe(
			"http://localhost:3001/api/games/steam/connect/callback?nonce=abc&return=security",
		);
		expect(buildSteamConnectCallbackUrl("http://localhost:3001", "abc")).toBe(
			"http://localhost:3001/api/games/steam/connect/callback?nonce=abc",
		);
	});

	test("parses only the known target", () => {
		expect(parseSteamConnectReturn("security")).toBe("security");
		expect(parseSteamConnectReturn("https://evil.example")).toBe("profile");
		expect(parseSteamConnectReturn(undefined)).toBe("profile");
	});

	test("maps the target to a fixed Settings path", () => {
		expect(steamConnectSettingsPath("security")).toBe("/me/settings/security");
		expect(steamConnectSettingsPath("profile")).toBe(
			"/me/settings/connections",
		);
	});
});
